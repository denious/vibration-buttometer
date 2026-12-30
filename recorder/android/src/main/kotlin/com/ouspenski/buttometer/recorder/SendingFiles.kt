package com.ouspenski.buttometer.recorder

import java.io.File

/** How far a drive has got, as it is written down. */
enum class Step {
    /** Being recorded. Found at a start of the app, it was cut off, and is to be sent as it is. */
    RECORDING,
    TO_SEND,

    /** The server has it. */
    SENT,

    /** The server won't take it: it goes again only when asked for. */
    REFUSED,

    /** Its recording couldn't be opened: it goes again only when asked for. */
    UNOPENED,

    /** Its result is on the device, written and read back: what is left is to delete the recording, in a store build. */
    KEPT,
}

/**
 * One drive on its way: its recording's name, its ID on the server and how far it has got. The ID is empty only for one
 * [Step.KEPT] whose name isn't an ID and that was never sent from here.
 */
data class Drive(val file: String, val id: String, val step: Step)

/**
 * What sending goes by: the server's address, null where there is none, whether drives may be kept, and the span,
 * on the device's clock, in which a server that isn't taking drives is left alone.
 */
data class SendingRules(val address: String?, val keep: Boolean, val busyFrom: Long, val busyUntil: Long)

/**
 * What is written down of the sending, in a folder of its own among the app's private files: one small file a drive,
 * so that a damaged one costs no other, and one for the rules. Every write is whole or never happened ([SafeFile]).
 */
class SendingFiles(private val folder: File) {

    /**
     * Every drive written down. One whose file can't be read is taken as to be sent, where its name gives its ID: a
     * drive sent twice counts once.
     */
    fun drives(): List<Drive> = folder.listFiles { f -> f.isFile && f.name.endsWith(DRIVE) }.orEmpty().mapNotNull { f ->
        val file = f.name.removeSuffix(DRIVE)
        val said = lines(f)
        val step = Step.entries.find { it.name == said["step"] } ?: Step.TO_SEND
        val id = said["id"]?.takeIf(ID::matches) ?: idOf(file) ?: if (step == Step.KEPT) "" else null
        id?.let { Drive(file, it, step) }
    }

    fun write(drive: Drive) = SafeFile.write(File(folder, drive.file + DRIVE), "id=${drive.id}\nstep=${drive.step.name}\n")

    fun remove(file: String) {
        File(folder, file + DRIVE).delete()
    }

    fun rules(): SendingRules {
        val said = lines(File(folder, RULES))
        return SendingRules(
            address = said["address"],
            // Only a plain yes keeps a drive.
            keep = said["keep"] == "yes",
            busyFrom = said["busy_from"]?.toLongOrNull() ?: 0,
            busyUntil = said["busy_until"]?.toLongOrNull() ?: 0,
        )
    }

    fun write(rules: SendingRules) = SafeFile.write(
        File(folder, RULES),
        buildString {
            rules.address?.let { append("address=$it\n") }
            append("keep=${if (rules.keep) "yes" else "no"}\nbusy_from=${rules.busyFrom}\nbusy_until=${rules.busyUntil}\n")
        },
    )

    private fun lines(f: File): Map<String, String> =
        runCatching { SafeFile.read(f) }.getOrNull().orEmpty().lines().filter { '=' in it }.associate { it.substringBefore('=') to it.substringAfter('=') }

    companion object {
        private const val DRIVE = ".drive"
        private const val RULES = "rules"

        /** A drive's ID on the server. */
        val ID = Regex("[0-9a-f]{32}")

        /** The ID a recording's name gives, or null for one from before names were that long. */
        fun idOf(file: String): String? = file.removeSuffix(".csv").takeIf(ID::matches)
    }
}
