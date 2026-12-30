package com.ouspenski.buttometer.recorder

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream
import java.nio.file.Files
import java.util.zip.GZIPInputStream
import kotlin.random.Random

class PayloadTest {
    private val fixture = File("../../fixtures/recording-v1.csv").readText(Charsets.UTF_8)

    /** A file that gives at most [most] bytes at a time, so that a line is cut anywhere. */
    private class Slow(text: String, private val most: Int) : InputStream() {
        private val from = ByteArrayInputStream(text.toByteArray(Charsets.UTF_8))
        override fun read(): Int = from.read()
        override fun read(b: ByteArray, off: Int, len: Int): Int = from.read(b, off, minOf(len, most))
    }

    private fun cut(text: String, most: Int = 1 shl 16): String =
        ByteArrayOutputStream().also { Payload.cut(Slow(text, most), it) }.toString("UTF-8")

    /** The same rule over a whole text at once, line by line, to hold the one that goes a piece at a time against. */
    private fun wholeCut(text: String): String = text.split("\n").filter { line ->
        !line.startsWith("#") || line.trimEnd() == "# vibration-buttometer recording" ||
            Regex("^#\\s*([A-Za-z_]+)=").find(line)?.let { it.groupValues[1] in Payload.SENT_NOTES } == true
    }.joinToString("\n")

    @Test
    fun sendsTheseNotesAndNoOthers() {
        // One added here is a change to what is sent, and to what the privacy policy says of it.
        assertEquals(listOf("format", "app", "phone", "sensor", "profile", "progress", "error", "end"), Payload.SENT_NOTES)
    }

    @Test
    fun sendsTheSharedExampleAsItIs() {
        assertEquals(fixture, cut(fixture))
    }

    @Test
    fun dropsANoteItDoesntNameWhereverItStands() {
        val extra = "# owner={\"name\":\"someone\"}"
        assertEquals(fixture, cut(fixture.replace("# format=1\n", "# format=1\n$extra\n# working={\"version\":5}\n")))
        assertEquals(fixture, cut(fixture.replace("# end=", "$extra\n# end=")))
        // At the very end the newline before it goes with it, whether or not one follows.
        assertEquals(fixture, cut("$fixture$extra\n"))
        assertEquals(fixture.trimEnd('\n'), cut("$fixture$extra"))
        assertEquals("", cut(extra))
    }

    @Test
    fun sendsARecordingCutMidLine() {
        val torn = fixture.substring(0, fixture.indexOf("0.052478000") + 20)
        assertEquals(torn, cut(torn))
        assertEquals("", cut(""))
        assertEquals("\n\n", cut("\n\n"))
    }

    @Test
    fun goesAPieceAtATimeToTheSameBytes() {
        val random = Random(7)
        val lines = fixture.trimEnd('\n').split("\n") +
            listOf("", "#", "# ", "# a note with no key", "#owner=1", "#format=1", "# format=1\r", "# vibration-buttometer recording \r", "# error={\"message\":\"nö space\"}", "#\t end=1", "# end_not=1")
        repeat(400) {
            val text = List(random.nextInt(1, 30)) { lines[random.nextInt(lines.size)] }.joinToString("\n") + if (random.nextBoolean()) "\n" else ""
            for (most in listOf(1, 7, 1 shl 16)) assertEquals(wholeCut(text), cut(text, most))
        }
    }

    @Test
    fun compressesToWhatItCuts() {
        val to = Files.createTempFile("drive", ".gz").toFile().apply { deleteOnExit() }
        Payload.compress({ ByteArrayInputStream(fixture.replace("# format=1\n", "# format=1\n# owner=1\n").toByteArray()) }, to)
        assertArrayEquals(fixture.toByteArray(), GZIPInputStream(to.inputStream()).readBytes())
        // The gzip header has room for a time, and none goes into it.
        assertArrayEquals(ByteArray(4), to.readBytes().copyOfRange(4, 8))
    }

    @Test
    fun aRecordingThatCannotBeReadIsNotTheNetworksDoing() {
        val to = Files.createTempFile("drive", ".gz").toFile().apply { deleteOnExit() }
        assertThrows(NotOpened::class.java) { Payload.compress({ throw FileNotFoundException("gone") }, to) }
        val breaks = object : InputStream() {
            override fun read(): Int = throw IOException("bad block")
            override fun read(b: ByteArray, off: Int, len: Int): Int = throw IOException("bad block")
        }
        assertThrows(NotOpened::class.java) { Payload.compress({ breaks }, to) }
        // No room for the copy is another matter.
        val nowhere = File(to, "drive.gz")
        val e = assertThrows(IOException::class.java) { Payload.compress({ ByteArrayInputStream(ByteArray(1)) }, nowhere) }
        assertFalse(e is NotOpened)
    }

    @Test
    fun stopsWhenAsked() {
        val out = ByteArrayOutputStream()
        var pieces = 0
        Payload.cut(Slow(fixture, 10), out) { pieces++ == 3 }
        assertTrue(out.size() < 40)
    }
}
