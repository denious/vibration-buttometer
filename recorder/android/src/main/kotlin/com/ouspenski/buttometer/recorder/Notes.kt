package com.ouspenski.buttometer.recorder

import java.io.File
import java.io.RandomAccessFile

/**
 * Notes added to a finished recording (docs/recording-format.md): `# key=value` at the end of the file, the value one line of JSON. A reader keeps the last
 * of a repeated note, so a second reading adds another.
 */
object Notes {
    private val KEY = Regex("[a-z][a-z_]*")

    /** Whether `key` and `json` make a note: a lower-case name, and a value on one line. */
    fun valid(key: String, json: String): Boolean =
        KEY.matches(key) && json.isNotEmpty() && json.none { it == '\n' || it == '\r' }

    /**
     * Adds the note at the end of [file]. A last line cut mid-line, with no newline after it, is
     * dropped first, as the readers drop it, so it never reads as whole.
     */
    fun append(file: File, key: String, json: String) {
        require(valid(key, json)) { "Not a note: $key" }
        RandomAccessFile(file, "rw").use { raf ->
            var end = raf.length()
            if (end > 0) {
                raf.seek(end - 1)
                if (raf.read() != '\n'.code) {
                    // back to the last newline, a block at a time
                    var keep = 0L
                    var pos = end
                    val buf = ByteArray(4096)
                    search@ while (pos > 0) {
                        val n = minOf(buf.size.toLong(), pos).toInt()
                        pos -= n
                        raf.seek(pos)
                        raf.readFully(buf, 0, n)
                        for (i in n - 1 downTo 0) {
                            if (buf[i] == '\n'.code.toByte()) {
                                keep = pos + i + 1
                                break@search
                            }
                        }
                    }
                    raf.setLength(keep)
                    end = keep
                }
            }
            raf.seek(end)
            raf.write("# $key=$json\n".toByteArray(Charsets.UTF_8))
        }
    }
}
