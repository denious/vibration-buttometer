package com.ouspenski.buttometer.recorder

import android.content.pm.ApplicationInfo
import java.io.File
import java.security.SecureRandom

/** The recordings folder's files, by the names the list gives them. */
object Recordings {
    enum class Deleted { DELETED, NO_RECORDING, RECORDING, FAILED }

    /**
     * A new recording's name: 128 random bits as hex, never a date. It is the drive's ID on the server too, where
     * knowing it is what lets a phone ask for the drive's answer, so it can't be one that is guessed.
     */
    fun newName(random: SecureRandom): String =
        ByteArray(16).also(random::nextBytes).joinToString("", postfix = ".csv") { "%02x".format(it) }

    /**
     * The recording named [name] in [dir], or null for any name that isn't a `.csv` file directly in
     * the folder: a path, `..`, or a file that isn't there.
     */
    fun find(dir: File, name: String): File? = File(dir, name).takeIf { named(name) && it.isFile }

    /** Whether [name] can be a recording's: a `.csv` file's, with no folder before it. */
    fun named(name: String): Boolean = name.endsWith(".csv") && name == File(name).name

    /**
     * Whether a build keeps every recording for good, by its application's flags: one that can be debugged does, and
     * one made for a store deletes each once its result is kept. The kind of build decides it, and no switch.
     */
    fun keptBy(applicationFlags: Int): Boolean = applicationFlags and ApplicationInfo.FLAG_DEBUGGABLE != 0

    /**
     * Moves every recording from [from] to [to], each copied whole beside its place, then put in it, and only then
     * deleted from [from]: the two are on different storage, where a plain rename fails. Its time goes with it, since
     * the list is in that order. One that can't be moved, such as on a full device, stays where it is, is told to
     * [failed], and is tried again the next time.
     */
    fun moveOver(from: File, to: File, failed: (String, Exception) -> Unit) {
        val files = from.listFiles { f -> f.isFile && f.name.endsWith(".csv") }.orEmpty()
        if (files.isEmpty()) return
        to.mkdirs()
        for (f in files) {
            val copy = File(to, "${f.name}.part")
            try {
                f.inputStream().use { input ->
                    copy.outputStream().use { out ->
                        input.copyTo(out)
                        out.fd.sync()
                    }
                }
                check(copy.length() == f.length()) { "the copy is ${copy.length()} bytes of ${f.length()}" }
                copy.setLastModified(f.lastModified())
                check(copy.renameTo(File(to, f.name))) { "the copy couldn't be put in its place" }
                check(f.delete()) { "the one it was copied from couldn't be deleted" }
            } catch (e: Exception) {
                copy.delete()
                failed(f.name, e)
            }
        }
    }
}
