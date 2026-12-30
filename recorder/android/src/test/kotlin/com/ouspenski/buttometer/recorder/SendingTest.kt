package com.ouspenski.buttometer.recorder

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.io.InputStream
import java.nio.file.Files
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import java.util.zip.GZIPInputStream
import kotlin.concurrent.thread

private val A = "a0".repeat(16) + ".csv"
private val B = "b1".repeat(16) + ".csv"
private val C = "c2".repeat(16) + ".csv"
private const val TEXT = "# vibration-buttometer recording\n# format=1\n# owner=1\nt,ax,ay,az,speed,speed_acc\n0.1,1,2,3,,\n"
private const val SENT = "# vibration-buttometer recording\n# format=1\nt,ax,ay,az,speed,speed_acc\n0.1,1,2,3,,\n"
private const val RESULT = "{\"shape\":5,\"results\":{\"unreadable\":\"short\"}}"

/** The sending on a phone that isn't there: its folders, its clock, its network and the jobs it was asked for. */
class SendingTest {
    private val root: File = Files.createTempDirectory("sending").toFile()
    private val recordings = File(root, "recordings").apply { mkdirs() }
    private val results = File(root, "results")
    private val cache = File(root, "cache")
    private val jobs = mutableListOf<Long>()
    private var clock = 1_000_000L
    private var online = true
    private var running: String? = null
    private var opens: (File) -> InputStream = ::FileInputStream
    private val server = FakeServer()

    /** The server: what it has, by the drive's ID, and what it says to the next. */
    private class FakeServer : Uploads {
        val drives = LinkedHashMap<String, String>()
        val urls = mutableListOf<String>()
        var says: Said = Said.Taken
        var before: (Cancel, (Long) -> Unit) -> Unit = { _, _ -> }

        override fun put(url: String, body: File, cancel: Cancel, gone: (Long) -> Unit): Said {
            urls.add(url)
            val text = GZIPInputStream(body.inputStream()).use { it.readBytes().toString(Charsets.UTF_8) }
            before(cancel, gone)
            if (says == Said.Taken) drives[url.substringAfter("/v1/drives/").substringBefore('?')] = text
            return says
        }
    }

    /** A phone starts the app's process: whatever was only in memory before is gone. */
    private fun start(store: Boolean = false) = Sending(
        recordings, results, File(root, "sending"), cache,
        keepsRecordings = !store, running = { running }, jobs = { jobs.add(it) }, signal = { online }, now = { clock }, open = { opens(it) },
    )

    /** The app opened, with a server to send to. */
    private fun opened(store: Boolean = false) = start(store).apply { set("https://server.test", keep = true) }

    private fun recording(file: String, at: Long = 1_700_000_000_000): File = File(recordings, file).apply {
        writeText(TEXT)
        setLastModified(at)
    }

    /** A whole recording, from its start to its end, [at] its time on the disk. */
    private fun Sending.record(file: String, at: Long = 1_700_000_000_000) {
        this.recording(file)
        this@SendingTest.recording(file, at)
        this.ended(file)
    }

    private fun Sending.round() = round(Cancel(), server)

    private fun Sending.of(file: String): Told? = drives().find { it.file == file }

    private fun id(file: String) = file.removeSuffix(".csv")

    @After
    fun clean() {
        root.deleteRecursively()
    }

    @Test
    fun aRecordingThatTheSystemDidNotLetBeginLeavesNothingAndIsNotSent() {
        val sending = opened()
        val file = recording(A)
        running = A
        sending.recording(A)
        sending.neverBegan(A)
        running = null
        assertFalse(file.exists())
        // In this process, and in one started later, which takes up what was cut off.
        for (s in listOf(sending, opened())) {
            assertEquals(emptyList<Told>(), s.drives())
            assertEquals(Next.Nothing, s.round())
        }
        assertEquals(emptyList<Long>(), jobs)
        assertEquals(emptyList<String>(), server.urls)
    }

    @Test
    fun aRecordingThatEndsIsSentByItselfCutToWhatIsNamed() {
        val sending = opened()
        recording(A)
        running = A
        sending.recording(A)
        assertEquals("nothing is said of one that is still running", null, sending.of(A))
        assertEquals(Sending.Asked.RECORDING, sending.send(A, null))
        running = null
        assertEquals("one that is over waits, also before its end is written down", Told(A, "waiting"), sending.of(A))
        assertEquals(emptyList<Long>(), jobs)
        sending.ended(A)
        assertEquals(listOf(0L), jobs)
        assertEquals(Told(A, "waiting"), sending.of(A))
        assertEquals(Next.Nothing, sending.round())
        assertEquals(listOf("https://server.test/v1/drives/${id(A)}?keep=yes"), server.urls)
        assertEquals(mapOf(id(A) to SENT), server.drives)
        assertEquals(Told(A, "sent"), sending.of(A))
        assertFalse("the compressed copy is gone", cache.exists())
        // Nothing more to do, now or in a process started later.
        assertEquals(Next.Nothing, sending.round())
        assertEquals(Next.Nothing, opened().round())
        assertEquals(1, server.urls.size)
    }

    @Test
    fun oneCutOffByACrashIsSentAtTheNextStart() {
        val before = opened()
        recording(A)
        before.recording(A)
        val after = opened()
        assertEquals(Told(A, "waiting"), after.of(A))
        assertEquals(listOf(0L), jobs)
        after.round()
        assertEquals(setOf(id(A)), server.drives.keys)
    }

    @Test
    fun aRecordingItNeverSawIsLeftAlone() {
        // One an earlier version recorded, which may have been read long ago: the app says when to send it.
        recording(A)
        recording("1a2b3c4d.csv")
        val sending = opened()
        assertEquals(emptyList<Told>(), sending.drives())
        assertEquals(Sending.Asked.WAITS, sending.send(A, null))
        assertEquals(Sending.Asked.NO_ID, sending.send("1a2b3c4d.csv", null))
        assertEquals(Sending.Asked.NO_ID, sending.send("1a2b3c4d.csv", "../../elsewhere"))
        assertEquals(Sending.Asked.WAITS, sending.send("1a2b3c4d.csv", "d3".repeat(16)))
        assertEquals(Sending.Asked.NO_RECORDING, sending.send(B, null))
        // The ID is written down with it, for the next process.
        opened().round()
        assertEquals(setOf(id(A), "d3".repeat(16)), server.drives.keys)
    }

    @Test
    fun closedMidUploadItGoesAgainWholeUnderTheSameIdAndCountsOnce() {
        val sending = opened()
        sending.record(A)
        val halfway = CompletableFuture<Unit>()
        val never = CompletableFuture<Unit>()
        server.before = { _, gone ->
            gone(1)
            halfway.complete(Unit)
            never.get()
        }
        // The process that dies here: nothing of it runs on.
        val dies = thread(isDaemon = true) { runCatching { sending.round() } }
        halfway.get(5, TimeUnit.SECONDS)
        server.before = { _, _ -> }
        val after = opened()
        assertEquals(Told(A, "waiting"), after.of(A))
        assertEquals(Next.Nothing, after.round())
        assertEquals(mapOf(id(A) to SENT), server.drives)
        assertEquals(Told(A, "sent"), after.of(A))
        dies.interrupt()
        dies.join()
    }

    @Test
    fun oneTakenButNotWrittenDownAsSentCountsOnce() {
        val sending = opened()
        sending.record(A)
        // The process dies after the server's answer and before the step is written.
        server.before = { _, _ -> server.drives[id(A)] = SENT; throw IllegalStateException("the process died") }
        assertEquals(Next.Again, sending.round())
        server.before = { _, _ -> }
        opened().round()
        assertEquals(mapOf(id(A) to SENT), server.drives)
        assertEquals(setOf("https://server.test/v1/drives/${id(A)}?keep=yes"), server.urls.toSet())
    }

    @Test
    fun oneTheServerWontTakeGoesAgainOnlyWhenAskedAndHoldsUpNoOther() {
        val sending = opened()
        sending.record(A, at = 1_700_000_002_000)
        sending.record(B, at = 1_700_000_001_000)
        server.says = Said.Refused
        server.before = { _, _ -> if (server.urls.size == 2) server.says = Said.Taken }
        assertEquals(Next.Nothing, sending.round())
        assertEquals("the newest goes first", listOf(id(A), id(B)), server.urls.map { it.substringAfter("drives/").substringBefore('?') })
        assertEquals(listOf(Told(A, "refused"), Told(B, "sent")), sending.drives())
        val after = opened()
        after.round()
        assertEquals(2, server.urls.size)
        assertEquals(Told(A, "refused"), after.of(A))
        after.send(A, null)
        after.round()
        assertEquals(Told(A, "sent"), after.of(A))
    }

    @Test
    fun aServerTakingNoDrivesIsLeftAloneForAsLongAsItSays() {
        val sending = opened()
        sending.record(A)
        sending.record(B)
        server.says = Said.Later(120)
        assertEquals(Next.After(120_000), sending.round())
        assertEquals("one try for them all", 1, server.urls.size)
        assertEquals(listOf(Why.BUSY, Why.BUSY), sending.drives().map { it.why })
        server.says = Said.Taken
        // Neither the next open nor a tap goes before then, and a round that comes too soon tries nothing.
        clock += 119_000
        jobs.clear()
        val after = opened()
        after.send(A, null)
        assertEquals(listOf(1_000L, 1_000L), jobs)
        assertEquals(Next.After(1_000), after.round())
        assertEquals(1, server.urls.size)
        clock += 1_000
        assertEquals(listOf(null, null), after.drives().map { it.why })
        assertEquals(Next.Nothing, after.round())
        assertEquals(2, server.drives.size)
    }

    @Test
    fun aServerThatDoesntSayHowLongIsLeftForAMinute() {
        val sending = opened()
        sending.record(A)
        server.says = Said.Later(null)
        assertEquals(Next.After(60_000), sending.round())
        // A clock turned back an hour doesn't make the wait an hour longer.
        clock -= 3_600_000
        server.says = Said.Taken
        assertEquals(Next.Nothing, sending.round())
    }

    @Test
    fun anAppTooOldStopsEverythingUntilTheNextOpen() {
        val sending = opened()
        sending.record(A)
        sending.record(B)
        jobs.clear()
        server.says = Said.TooOld
        assertEquals(Next.Nothing, sending.round())
        assertEquals(1, server.urls.size)
        assertEquals(listOf(Why.TOO_OLD, Why.TOO_OLD), sending.drives().map { it.why })
        assertEquals("no job is asked for", emptyList<Long>(), jobs)
        // After the update.
        server.says = Said.Taken
        val after = opened()
        assertEquals(listOf(0L), jobs)
        after.round()
        assertEquals(2, server.drives.size)
    }

    @Test
    fun noNetworkIsAWaitWithOneTryForThemAll() {
        val sending = opened()
        online = false
        sending.record(A)
        sending.record(B)
        assertEquals(listOf(Why.SIGNAL, Why.SIGNAL), sending.drives().map { it.why })
        // It went between the job's start and the call.
        server.before = { _, _ -> throw IOException("unreachable") }
        assertEquals(Next.Again, sending.round())
        assertEquals(1, server.urls.size)
        jobs.clear()
        sending.signalChanged()
        assertEquals(emptyList<Long>(), jobs)
        online = true
        assertEquals("the last try failed on the network", Why.SIGNAL, sending.of(A)?.why)
        sending.signalChanged()
        assertEquals("a network that is back is a round at once", listOf(0L), jobs)
        server.before = { _, _ -> }
        assertEquals(Next.Nothing, sending.round())
        assertEquals(2, server.drives.size)
    }

    @Test
    fun withNoAddressNothingIsSentAndEveryDriveWaits() {
        val sending = start()
        sending.record(A)
        sending.set(null, keep = true)
        assertEquals(emptyList<Long>(), jobs)
        assertEquals(Next.Nothing, sending.round())
        assertEquals(Told(A, "waiting"), sending.of(A))
        assertEquals(emptyList<String>(), server.urls)
        // The address holds for a process the system starts for the job alone.
        sending.set("https://server.test/", keep = true)
        assertEquals(listOf(0L), jobs)
        start().round()
        assertEquals(listOf("https://server.test/v1/drives/${id(A)}?keep=yes"), server.urls)
    }

    @Test
    fun theSwitchCountsAsItStandsWhenTheUploadBegins() {
        val sending = opened()
        sending.record(A, at = 1_700_000_002_000)
        sending.record(B, at = 1_700_000_001_000)
        sending.set("https://server.test", keep = false)
        // Turned on again while the first is on its way: that one keeps its no, and the next has its yes.
        server.before = { _, _ -> sending.set("https://server.test", keep = true) }
        sending.round()
        assertEquals(listOf("no", "yes"), server.urls.map { it.substringAfter("keep=") })
        // A process started for the job alone goes by what was written down.
        sending.set("https://server.test", keep = false)
        server.before = { _, _ -> }
        sending.record(C)
        start().round()
        assertEquals("no", server.urls.last().substringAfter("keep="))
    }

    @Test
    fun aDriveThatEndsMidRoundIsTakenUpByIt() {
        val sending = opened()
        sending.record(A)
        jobs.clear()
        server.before = { _, _ -> if (server.urls.size == 1) sending.record(B) }
        assertEquals(Next.Nothing, sending.round())
        assertEquals(setOf(id(A), id(B)), server.drives.keys)
        assertEquals("a job asked for now would stop the one under way", emptyList<Long>(), jobs)
        sending.record(C)
        assertEquals(listOf(0L), jobs)
    }

    @Test
    fun saysHowFarItHasGotByWholePercents() {
        val sending = opened()
        sending.record(A)
        sending.record(B, at = 1_600_000_000_000)
        val said = mutableListOf<Told?>()
        sending.listen { said.add(sending.of(A)) }
        var length = 0L
        server.before = { _, gone ->
            length = File(cache, "drive.gz").length()
            assertEquals("the other one waits its turn", Told(if (server.urls.size == 1) B else A, if (server.urls.size == 1) "waiting" else "sent"), sending.of(if (server.urls.size == 1) B else A))
            if (server.urls.size == 1) for (n in 1..length) gone(n)
        }
        sending.round()
        val shares = said.filter { it?.state == "sending" }.map { it!!.percent!! }
        assertEquals(shares.distinct(), shares)
        assertEquals(shares.sorted(), shares)
        assertEquals(listOf(0, 100), listOf(shares.first(), shares.last()))
        assertTrue(length > 0 && shares.size > 20)
        assertEquals(Told(A, "sent"), said.last())
    }

    @Test
    fun theSystemsStopEndsTheRoundAndTheDriveGoesAgain() {
        val sending = opened()
        sending.record(A)
        sending.record(B)
        val stop = Cancel()
        server.before = { cancel, _ ->
            stop.ask()
            assertTrue(cancel.asked)
            throw IOException("closed")
        }
        assertEquals(Next.Stopped, sending.round(stop, server))
        assertEquals(1, server.urls.size)
        assertEquals("a stop is no want of signal", listOf(null, null), sending.drives().map { it.why })
        server.before = { _, _ -> }
        assertEquals(Next.Nothing, sending.round())
        assertEquals(2, server.drives.size)
        assertEquals("stopped before it began", Next.Stopped, sending.round(stop, server))
    }

    @Test
    fun oneWhoseRecordingCannotBeOpenedHoldsUpNoOther() {
        val sending = opened()
        sending.record(A, at = 1_700_000_002_000)
        sending.record(B, at = 1_700_000_001_000)
        opens = { f -> if (f.name == A) throw IOException("bad block") else FileInputStream(f) }
        assertEquals(Next.Nothing, sending.round())
        assertEquals(listOf(Told(A, "unopened"), Told(B, "sent")), sending.drives())
        opens = ::FileInputStream
        val after = opened()
        after.round()
        assertEquals(1, server.urls.size)
        after.send(A, null)
        after.round()
        assertEquals(Told(A, "sent"), after.of(A))
    }

    @Test
    fun aDeviceWithNoRoomToCompressIsAWait() {
        val sending = opened()
        sending.record(A)
        // A file where the folder should be: nothing can be written there.
        cache.writeText("")
        assertEquals(Next.Again, sending.round())
        assertEquals(Told(A, "waiting"), sending.of(A))
        assertEquals(emptyList<String>(), server.urls)
        cache.delete()
        assertEquals(Next.Nothing, sending.round())
    }

    @Test
    fun aStoreBuildDeletesTheRecordingOnceItsResultReadsBack() {
        val sending = opened(store = true)
        sending.record(A)
        sending.round()
        assertTrue("the recording goes", sending.keepResult(A, RESULT))
        assertFalse(File(recordings, A).exists())
        assertEquals(emptyList<Told>(), sending.drives())
        assertEquals(RESULT, sending.result(A))
        assertEquals(RESULT, opened(store = true).result(A))
        assertEquals(null, sending.result(B))
    }

    @Test
    fun aDevelopmentBuildKeepsEveryRecording() {
        val sending = opened()
        sending.record(A)
        sending.round()
        assertFalse("the recording stays", sending.keepResult(A, RESULT))
        assertEquals(TEXT, File(recordings, A).readText())
        // Read, and so nothing more of it is said or sent, now or later.
        for (s in listOf(sending, opened())) {
            assertEquals(emptyList<Told>(), s.drives())
            assertEquals(RESULT, s.result(A))
            s.round()
        }
        assertEquals(1, server.urls.size)
    }

    @Test
    fun theKindOfBuildDecidesWhatIsKept() {
        val debuggable = 0x2
        assertTrue(Recordings.keptBy(debuggable or 0x20000))
        assertFalse(Recordings.keptBy(0x20000))
        assertFalse(Recordings.keptBy(0))
    }

    @Test
    fun aResultThatCannotBeWrittenLeavesTheRecordingAlone() {
        val sending = opened(store = true)
        sending.record(A)
        sending.round()
        results.writeText("a file where the folder should be")
        assertThrows(IOException::class.java) { sending.keepResult(A, RESULT) }
        assertEquals(TEXT, File(recordings, A).readText())
        assertEquals(Told(A, "sent"), sending.of(A))
        assertEquals(null, sending.result(A))
        val after = opened(store = true)
        assertEquals(Told(A, "sent"), after.of(A))
        results.delete()
        assertTrue(after.keepResult(A, RESULT))
    }

    @Test
    fun aResultWrittenOverAnotherIsWholeOrTheOneBefore() {
        val sending = opened()
        sending.record(A)
        sending.keepResult(A, RESULT)
        // The write beside it can't be made, so what was kept stays.
        val beside = File(results, id(A) + ".json" + SafeFile.BESIDE).apply { mkdirs() }
        File(beside, "in the way").writeText("")
        assertThrows(IOException::class.java) { sending.keepResult(A, "{}") }
        assertEquals(RESULT, sending.result(A))
        beside.deleteRecursively()
        sending.keepResult(A, "{}")
        assertEquals("{}", sending.result(A))
    }

    @Test
    fun stoppedBetweenTheResultAndTheRecordingItFinishesAtTheNextStart() {
        recording(A)
        recording(B)
        recording("1a2b3c4d.csv")
        SafeFile.write(File(results, id(A) + ".json"), RESULT)
        SafeFile.write(File(results, "1a2b3c4d.json"), RESULT)
        SendingFiles(File(root, "sending")).run {
            write(Drive(A, id(A), Step.KEPT))
            write(Drive(B, id(B), Step.KEPT))
            write(Drive("1a2b3c4d.csv", "", Step.KEPT))
        }
        val sending = opened(store = true)
        assertEquals(listOf(B), recordings.list()!!.toList())
        // B's result never reached the storage, so its recording stays, and the server is asked again.
        assertEquals(listOf(Told(B, "sent")), sending.drives())
    }

    @Test
    fun aRunningRecordingIsNeitherReadNorDeleted() {
        val sending = opened(store = true)
        recording(A)
        sending.recording(A)
        assertThrows(IOException::class.java) { sending.keepResult(A, RESULT) }
        assertEquals(Recordings.Deleted.RECORDING, sending.delete(A))
        assertTrue(File(recordings, A).exists())
    }

    @Test
    fun deletesAllThereIsOfADrive() {
        val sending = opened()
        sending.record(A)
        sending.round()
        sending.keepResult(A, RESULT)
        recording(C)
        assertEquals(Recordings.Deleted.DELETED, sending.delete(A))
        assertEquals("and nothing of another's", listOf(C), recordings.list()!!.toList() + results.list()!!.toList())
        assertEquals(Recordings.Deleted.NO_RECORDING, sending.delete(A))
        for (name in listOf("", "../$A", "rules")) assertEquals(name, Recordings.Deleted.NO_RECORDING, sending.delete(name))
        // One whose recording has gone already still has its result to delete.
        val store = opened(store = true)
        store.record(B)
        store.keepResult(B, RESULT)
        assertEquals(Recordings.Deleted.DELETED, store.delete(B))
        assertEquals(null, store.result(B))
    }

    @Test
    fun aDriveDeletedMidUploadStopsAndTheNextGoesOn() {
        val sending = opened()
        sending.record(A, at = 1_700_000_002_000)
        sending.record(B, at = 1_700_000_001_000)
        server.before = { cancel, _ ->
            if (server.urls.size == 1) {
                assertEquals(Recordings.Deleted.DELETED, sending.delete(A))
                assertTrue("the upload is told to stop", cancel.asked)
                throw IOException("closed")
            }
        }
        assertEquals(Next.Nothing, sending.round())
        assertEquals(setOf(id(B)), server.drives.keys)
        assertEquals(listOf(Told(B, "sent")), sending.drives())
        assertFalse(File(recordings, A).exists())
        assertEquals(null, opened().of(A))
    }

    @Test
    fun oneTakenAsItWasDeletedIsNotBroughtBack() {
        val sending = opened()
        sending.record(A)
        server.before = { _, _ -> sending.delete(A) }
        assertEquals(Next.Nothing, sending.round())
        assertEquals(emptyList<Told>(), sending.drives())
        assertEquals(emptyList<Told>(), opened().drives())
    }

    @Test
    fun aDriveWhoseRecordingIsGoneHasNothingToSend() {
        val sending = opened()
        sending.record(A)
        File(recordings, A).delete()
        assertEquals(Next.Nothing, sending.round())
        assertEquals(emptyList<Told>(), sending.drives())
        assertEquals(emptyList<String>(), server.urls)
    }

    @Test
    fun oneWrittenDownInADamagedFileGoesAgain() {
        val sending = opened()
        sending.record(A)
        sending.round()
        File(File(root, "sending"), "$A.drive").writeBytes(ByteArray(40))
        opened().round()
        assertEquals(2, server.urls.size)
        assertEquals(setOf(id(A)), server.drives.keys)
    }

    @Test
    fun aJobTheSystemRefusesIsNoFaultOfTheDrives() {
        recording(A)
        val sending = Sending(recordings, results, File(root, "sending"), cache, true, running = { null }, jobs = { throw IllegalStateException("refused") }, signal = { true })
        sending.set("https://server.test", keep = true)
        sending.ended(A)
        assertEquals(Told(A, "waiting"), sending.of(A))
        opened()
        assertEquals("the next open asks again", listOf(0L), jobs)
    }
}
