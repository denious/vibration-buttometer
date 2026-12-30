package com.ouspenski.buttometer.recorder

import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.CopyOnWriteArraySet

/** Why a drive waits, in the word the app knows it by. */
enum class Why(val word: String) { SIGNAL("signal"), BUSY("busy"), TOO_OLD("too-old") }

/** A drive as the app is told of it: `DriveSending` in recorder/src/definitions.ts, its share in whole percents. */
data class Told(val file: String, val state: String, val why: Why? = null, val percent: Int? = null)

/** What a round of sending leaves to do. */
sealed interface Next {
    /** Nothing, until another drive or the next open of the app. */
    data object Nothing : Next

    /** The network failed, or the device had no room: another round, each one later than the last. */
    data object Again : Next

    /** The server isn't taking drives: another round once the time it gave is over. */
    data class After(val ms: Long) : Next

    /** The system stopped the round, and starts another by itself. */
    data object Stopped : Next
}

/**
 * Sends each finished recording and keeps each result, with the app open or closed. Every step is written down before
 * it is taken ([SendingFiles]), so whatever stops the process, the next one goes on from there: a drive that was on its
 * way goes again, whole, under the same ID, and the server counts it once.
 *
 * One of these serves the whole process, on any thread. Nothing here knows Android: [jobs] asks for a round after so
 * many ms, [signal] says whether there is a network, and [now] is the device's clock.
 */
class Sending(
    private val recordings: File,
    private val results: File,
    folder: File,
    /** Where a drive is compressed before it goes; whatever is left there is of no use to the next one. */
    private val cache: File,
    /** A development build keeps every recording, and a store build none whose result is in ([Recordings.keptBy]). */
    private val keepsRecordings: Boolean,
    /** The recording in progress, if any. */
    private val running: () -> String?,
    private val jobs: (afterMs: Long) -> Unit,
    private val signal: () -> Boolean,
    private val now: () -> Long = System::currentTimeMillis,
    private val log: (String, Throwable?) -> Unit = { _, _ -> },
    private val open: (File) -> InputStream = ::FileInputStream,
) {
    /** The drive whose turn it is. */
    private class Turn(val drive: Drive) {
        val cancel = Cancel()

        @Volatile var percent = 0
    }

    private val files = SendingFiles(folder)
    private val listeners = CopyOnWriteArraySet<() -> Unit>()

    /** Held for a whole round, so that a round the system starts again waits for the one it stopped to let go. */
    private val oneRound = Any()

    // Everything below is read and changed under this object's own lock, which is never held while a drive is on its way.
    private val known = LinkedHashMap<String, Drive>()
    private var rules = files.rules()
    private var held: Why? = null
    private var turn: Turn? = null
    private var inRound = false

    init {
        cache.deleteRecursively()
        for (drive in files.drives()) {
            known[drive.file] = drive
            when {
                drive.step == Step.KEPT -> finish(drive)
                Recordings.find(recordings, drive.file) == null -> drop(drive.file)
                // Cut off by a crash, or by the device going down.
                drive.step == Step.RECORDING -> note(drive.copy(step = Step.TO_SEND))
            }
        }
    }

    /** Calls [listener] at every change, on whichever thread made it. */
    fun listen(listener: () -> Unit) {
        listeners.add(listener)
    }

    fun unlisten(listener: () -> Unit) {
        listeners.remove(listener)
    }

    /** The network came or went: what a waiting drive waits for may have changed. */
    fun signalChanged() {
        if (synchronized(this) { held == Why.SIGNAL } && signal()) wake()
        changed()
    }

    /**
     * What sending goes by from now on, then a round for what is waiting. Throws when it can't be written down, though
     * it holds until the process ends.
     */
    fun set(address: String?, keep: Boolean) {
        try {
            synchronized(this) {
                rules = rules.copy(address = address?.trim()?.trimEnd('/')?.ifEmpty { null }, keep = keep)
                files.write(rules)
            }
        } finally {
            wake()
            changed()
        }
    }

    /** A recording has begun. Written down now, so that one cut off is found at the next start and sent. */
    fun recording(file: String) {
        val id = SendingFiles.idOf(file) ?: return
        synchronized(this) { note(Drive(file, id, Step.RECORDING)) }
    }

    /** A recording the system didn't let begin: nothing is left of it, and nothing is sent. */
    fun neverBegan(file: String) {
        synchronized(this) {
            Recordings.find(recordings, file)?.delete()
            drop(file)
        }
    }

    /** A recording has ended, however it ended: it is to be sent. */
    fun ended(file: String) {
        val id = SendingFiles.idOf(file) ?: return
        synchronized(this) { note(Drive(file, id, Step.TO_SEND)) }
        wake()
        changed()
    }

    enum class Asked { WAITS, NO_RECORDING, RECORDING, NO_ID }

    /**
     * Sends a finished recording, or sends it again; one on its way goes on. [id] is for a recording whose name isn't
     * one. Throws when it can't be written down.
     */
    fun send(file: String, id: String?): Asked {
        synchronized(this) {
            val before = known[file]
            if (before?.step == Step.RECORDING) return Asked.RECORDING
            if (Recordings.find(recordings, file) == null) return Asked.NO_RECORDING
            val its = id?.takeIf(SendingFiles.ID::matches) ?: before?.id?.ifEmpty { null } ?: SendingFiles.idOf(file) ?: return Asked.NO_ID
            val drive = Drive(file, its, Step.TO_SEND)
            if (drive != before) {
                files.write(drive)
                known[file] = drive
            }
        }
        wake()
        changed()
        return Asked.WAITS
    }

    /**
     * Every drive sent or to be sent whose result isn't kept yet. A recording is on it from the moment it is over, also
     * while its end is still being written down: one that is finished and not here is one this never knew.
     */
    fun drives(): List<Told> {
        val there = signal()
        return synchronized(this) {
            // Asked under the lock: a recording is in progress before it is written down as one.
            val running = running()
            val why = when {
                rules.address == null -> null
                held == Why.TOO_OLD -> held
                busyMs() > 0 -> Why.BUSY
                !there -> Why.SIGNAL
                else -> held
            }
            known.values.mapNotNull { drive ->
                when (drive.step) {
                    Step.RECORDING -> if (drive.file == running) null else Told(drive.file, "waiting", why)
                    Step.KEPT -> null
                    Step.TO_SEND -> turn?.takeIf { it.drive === drive }?.let { Told(drive.file, "sending", percent = it.percent) }
                        ?: Told(drive.file, "waiting", why)
                    Step.SENT -> Told(drive.file, "sent")
                    Step.REFUSED -> Told(drive.file, "refused")
                    Step.UNOPENED -> Told(drive.file, "unopened")
                }
            }
        }
    }

    /**
     * Keeps a drive's result and reads it back; the recording goes only after that, and only in a store build. Gives
     * whether the recording is gone. Throws, with the recording as it was, when the result can't be kept.
     */
    fun keepResult(file: String, text: String): Boolean {
        val at = resultFile(file) ?: throw IOException("Not a recording's name.")
        if (synchronized(this) { known[file]?.step == Step.RECORDING }) throw IOException("That recording is still running.")
        SafeFile.write(at, text)
        if (SafeFile.read(at) != text) {
            at.delete()
            throw IOException("The result didn't read back as it was written.")
        }
        val (gone, running) = synchronized(this) {
            val drive = Drive(file, known[file]?.id ?: SendingFiles.idOf(file) ?: "", Step.KEPT)
            files.write(drive)
            known[file] = drive
            finish(drive) to turn?.takeIf { it.drive.file == file }
        }
        running?.cancel?.ask()
        changed()
        return gone
    }

    /** A kept result as it was given, or null where there is none. */
    fun result(file: String): String? = resultFile(file)?.let(SafeFile::read)

    /**
     * Deletes all there is of a drive, its recording first: whatever stops this halfway, nothing of a drive somebody
     * deleted is sent.
     */
    fun delete(file: String): Recordings.Deleted {
        val result = resultFile(file) ?: return Recordings.Deleted.NO_RECORDING
        val running = synchronized(this) {
            val drive = known[file]
            if (drive?.step == Step.RECORDING) return Recordings.Deleted.RECORDING
            val recording = Recordings.find(recordings, file)
            if (drive == null && recording == null && !result.exists()) return Recordings.Deleted.NO_RECORDING
            if (recording != null && !recording.delete()) return Recordings.Deleted.FAILED
            drop(file)
            turn?.takeIf { it.drive.file == file }
        }
        running?.cancel?.ask()
        val deleted = !result.exists() || result.delete()
        changed()
        return if (deleted) Recordings.Deleted.DELETED else Recordings.Deleted.FAILED
    }

    /** Asks for a round where something waits to be sent. A round under way takes up by itself what has come since. */
    fun wake() {
        val afterMs = synchronized(this) {
            if (inRound || rules.address == null || known.values.none { it.step == Step.TO_SEND }) return
            busyMs()
        }
        try {
            jobs(afterMs)
        } catch (e: RuntimeException) {
            // The drive is written down, so the next open of the app asks again.
            log("The system took no job", e)
        }
    }

    /**
     * Sends what waits, the newest first, until nothing does or something stops it. What stops one drive stops the
     * rest, so many drives waiting make one try and not one each; a drive the server won't take, or whose recording
     * can't be opened, holds up no other. [stop] is the system's.
     */
    fun round(stop: Cancel, uploads: Uploads): Next = synchronized(oneRound) {
        synchronized(this) { inRound = true }
        try {
            var next: Next? = null
            while (next == null) next = one(stop, uploads)
            next
        } catch (e: RuntimeException) {
            log("The sending failed", e)
            Next.Again
        } finally {
            stop.by(null)
            synchronized(this) {
                inRound = false
                turn = null
            }
            cache.deleteRecursively()
            changed()
        }
    }

    /** One drive's turn; null when the next can have its own. */
    private fun one(stop: Cancel, uploads: Uploads): Next? {
        val (its, address) = synchronized(this) {
            val address = rules.address
            val drive = if (address == null || stop.asked || busyMs() > 0) null else newest()
            if (drive == null || address == null) {
                // Said while nobody else can add a drive, so that one added after this asks for a round of its own.
                inRound = false
                return if (stop.asked) Next.Stopped else if (address != null && busyMs() > 0) Next.After(busyMs()) else Next.Nothing
            }
            held = null
            Turn(drive).also { turn = it } to address
        }
        val drive = its.drive
        stop.by { its.cancel.ask() }
        changed()
        var compressed = false
        var said: Said? = null
        var failed: IOException? = null
        try {
            cache.mkdirs()
            val body = File(cache, "drive.gz")
            Payload.compress({ open(File(recordings, drive.file)) }, body) { its.cancel.asked }
            compressed = true
            if (!its.cancel.asked) {
                val length = body.length()
                // The switch as it stands now, however long the drive has waited.
                val keep = synchronized(this) { rules.keep }
                said = uploads.put("$address/v1/drives/${drive.id}?keep=${if (keep) "yes" else "no"}", body, its.cancel) { gone ->
                    val percent = (gone * 100 / length).toInt()
                    if (percent != its.percent) {
                        its.percent = percent
                        changed()
                    }
                }
            }
        } catch (e: IOException) {
            failed = e
        }
        val next = synchronized(this) {
            turn = null
            // Deleted, or its result kept, while it was on its way: there is nothing left to say of it.
            if (known[drive.file] !== drive) null else settle(drive, said, failed, its.cancel.asked, compressed)
        }
        changed()
        return next
    }

    /** Writes down what came of [drive]'s turn, and says what comes next: null for the next drive's. */
    private fun settle(drive: Drive, said: Said?, failed: IOException?, stopped: Boolean, compressed: Boolean): Next? {
        when (said) {
            Said.Taken -> note(drive.copy(step = Step.SENT))
            Said.Refused -> note(drive.copy(step = Step.REFUSED))
            Said.TooOld -> {
                held = Why.TOO_OLD
                return Next.Nothing
            }
            is Said.Later -> {
                val ms = (said.seconds ?: BUSY_S).coerceIn(1, LONGEST_S) * 1000
                rules = rules.copy(busyFrom = now(), busyUntil = now() + ms)
                tell("Couldn't write down when to try again") { files.write(rules) }
                return Next.After(ms)
            }
            null -> when {
                // The system asked: the next turn sees it, and ends the round.
                stopped -> Unit
                failed is NotOpened -> {
                    log("Couldn't open ${drive.file} to send it", failed)
                    if (File(recordings, drive.file).exists()) note(drive.copy(step = Step.UNOPENED)) else drop(drive.file)
                }
                else -> {
                    log("Couldn't send ${drive.file}", failed)
                    // One that couldn't be compressed never got as far as the network: the device had no room for it.
                    if (compressed) held = Why.SIGNAL
                    return Next.Again
                }
            }
        }
        return null
    }

    /** The drive whose turn it is, in the list's own order. Those whose recording is gone have nothing to send. */
    private fun newest(): Drive? {
        val waiting = known.values.filter { it.step == Step.TO_SEND }
        val (here, gone) = waiting.partition { File(recordings, it.file).exists() }
        gone.forEach { drop(it.file) }
        return here.maxByOrNull { File(recordings, it.file).lastModified() }
    }

    /** How long a server that isn't taking drives is still left alone, ms. A clock turned back since doesn't make it longer. */
    private fun busyMs(): Long {
        val t = now()
        return if (t in rules.busyFrom until rules.busyUntil) rules.busyUntil - t else 0
    }

    /**
     * The end of a drive whose result is kept. Gives whether its recording is gone; one that can't be deleted is tried
     * again at the next start.
     */
    private fun finish(drive: Drive): Boolean {
        val recording = File(recordings, drive.file)
        if (resultFile(drive.file)?.isFile != true) {
            // The result never reached the storage: the server is asked for it again.
            if (recording.exists() && drive.id.isNotEmpty()) note(drive.copy(step = Step.SENT)) else drop(drive.file)
            return !recording.exists()
        }
        if (!keepsRecordings) recording.delete()
        val gone = !recording.exists()
        if (gone || keepsRecordings) drop(drive.file)
        return gone
    }

    /** Writes down how far a drive has got. A write that fails is logged and the drive goes on: the step before it leads to the same end. */
    private fun note(drive: Drive) {
        known[drive.file] = drive
        tell("Couldn't write down ${drive.file} as ${drive.step}") { files.write(drive) }
    }

    private fun drop(file: String) {
        known.remove(file)
        files.remove(file)
    }

    private fun tell(what: String, write: () -> Unit) {
        try {
            write()
        } catch (e: IOException) {
            log(what, e)
        }
    }

    private fun changed() = listeners.forEach { it() }

    /** Where a drive's result is kept, or null for a name that isn't a recording's. */
    private fun resultFile(file: String): File? =
        if (Recordings.named(file)) File(results, file.removeSuffix(".csv") + ".json") else null

    private companion object {
        /** How long to leave a server that isn't taking drives, where it doesn't say, s. */
        const val BUSY_S = 60L

        /** The longest it is left on its own word, s: a day. */
        const val LONGEST_S = 86_400L
    }
}
