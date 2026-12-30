package com.ouspenski.buttometer.recorder

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.channels.FileChannel
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.nio.file.StandardOpenOption

/** Small private files that have to live through a stop at any moment: each write is whole, or it never happened. */
object SafeFile {
    /** What a write cut off leaves beside the file it was for. */
    const val BESIDE = ".part"

    /** Writes [text] beside [file], sees it onto the storage, then puts it in its place. Throws with [file] as it was. */
    fun write(file: File, text: String) {
        val folder = file.absoluteFile.parentFile!!
        folder.mkdirs()
        val beside = File(folder, file.name + BESIDE)
        try {
            FileOutputStream(beside).use { out ->
                out.write(text.toByteArray(Charsets.UTF_8))
                out.fd.sync()
            }
            Files.move(beside.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
        } catch (e: IOException) {
            beside.delete()
            throw e
        }
        // The new name too, where the system lets a folder be opened for it.
        runCatching { FileChannel.open(folder.toPath(), StandardOpenOption.READ).use { it.force(true) } }
    }

    /** The file's text, or null where there is no such file. */
    fun read(file: File): String? = if (file.isFile) file.readText(Charsets.UTF_8) else null
}
