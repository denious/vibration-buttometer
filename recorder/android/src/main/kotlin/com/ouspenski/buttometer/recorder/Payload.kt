package com.ouspenski.buttometer.recorder

import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.zip.GZIPOutputStream

/** The recording couldn't be read off the device, which is never the network's doing. */
class NotOpened(cause: Throwable) : IOException("The recording couldn't be opened.", cause)

/**
 * What is sent of a recording: its first line, the notes in [SENT_NOTES], the column row and every row. It goes
 * through a piece at a time, so an hour's drive takes no more memory than a minute's.
 */
object Payload {
    /**
     * The notes that are sent; any other is dropped, so a note added to the format later goes only once it is named
     * here. A change to this list is a change to what the privacy policy says is sent.
     */
    val SENT_NOTES: List<String> = listOf("format", "app", "phone", "sensor", "profile", "progress", "error", "end")

    private const val NEWLINE = '\n'.code.toByte()
    private const val HASH = '#'.code.toByte()
    private const val PIECE = 1 shl 16
    private val KEY = Regex("^#\\s*([A-Za-z_]+)=")

    /** Whether a line starting with `#` is sent. */
    private fun sends(note: String): Boolean =
        note.trimEnd() == RecordingWriter.FIRST_LINE || KEY.find(note)?.let { it.groupValues[1] in SENT_NOTES } == true

    /**
     * Copies what is sent of the recording in [from] to [to]. Newlines stand between the lines that are kept, as the
     * recording has them. It ends early once [stopped] says so. Throws [NotOpened] when [from] can't be read.
     */
    fun cut(from: InputStream, to: OutputStream, stopped: () -> Boolean = { false }) {
        val piece = ByteArray(PIECE)
        val note = ByteArrayOutputStream()
        var atStart = true
        var inNote = false
        var wrote = false

        fun beginLine() {
            if (wrote) to.write(NEWLINE.toInt())
            wrote = true
        }

        // A note is gathered whole before it is judged; a row passes straight through.
        fun endNote() {
            if (sends(String(note.toByteArray(), Charsets.UTF_8))) {
                beginLine()
                note.writeTo(to)
            }
            note.reset()
        }

        while (!stopped()) {
            val n = try {
                from.read(piece)
            } catch (e: IOException) {
                throw NotOpened(e)
            }
            if (n < 0) break
            var at = 0
            while (at < n) {
                if (atStart) {
                    atStart = false
                    inNote = piece[at] == HASH
                    if (!inNote) beginLine()
                }
                var end = at
                while (end < n && piece[end] != NEWLINE) end++
                if (inNote) note.write(piece, at, end - at) else to.write(piece, at, end - at)
                if (end < n) {
                    if (inNote) endNote()
                    atStart = true
                    end++
                }
                at = end
            }
        }
        // After the last newline comes one more line, an empty one.
        if (atStart) beginLine() else if (inNote) endNote()
    }

    /** Writes what is sent of the recording that [open] gives, compressed with gzip, to [to]. */
    fun compress(open: () -> InputStream, to: File, stopped: () -> Boolean = { false }) {
        val from = try {
            open()
        } catch (e: IOException) {
            throw NotOpened(e)
        }
        from.use { GZIPOutputStream(to.outputStream(), PIECE).use { out -> cut(from, out, stopped) } }
    }
}
