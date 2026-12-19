package com.ouspenski.buttometer.recorder

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class NotesTest {
    private fun temp(text: String): File = File.createTempFile("recording", ".csv").apply {
        deleteOnExit()
        writeText(text, Charsets.UTF_8)
    }

    @Test
    fun addsTheNoteAtTheEnd() {
        val f = temp("# vibration-buttometer recording\n# format=1\nt,ax,ay,az,speed,speed_acc\n0.000000000,0.1,9.8,0.0,,\n# end={\"samples\":1}\n")
        Notes.append(f, "working", """{"version":1,"tire":{"turnsPerMph":0.1907}}""")
        val lines = f.readText(Charsets.UTF_8).lines()
        assertEquals("# end={\"samples\":1}", lines[lines.size - 3])
        assertEquals("""# working={"version":1,"tire":{"turnsPerMph":0.1907}}""", lines[lines.size - 2])
        assertEquals("", lines.last())
    }

    @Test
    fun dropsALastLineCutMidLineFirst() {
        val f = temp("# vibration-buttometer recording\n# format=1\nt,ax,ay,az,speed,speed_acc\n0.000000000,0.1,9.8,0.0,,\n0.002478000,0.1,9.")
        Notes.append(f, "working", "{}")
        assertEquals(
            "# vibration-buttometer recording\n# format=1\nt,ax,ay,az,speed,speed_acc\n0.000000000,0.1,9.8,0.0,,\n# working={}\n",
            f.readText(Charsets.UTF_8),
        )
    }

    @Test
    fun dropsACutLineLongerThanABlock() {
        val f = temp("t,ax,ay,az,speed,speed_acc\n" + "x".repeat(10_000))
        Notes.append(f, "working", "{}")
        assertEquals("t,ax,ay,az,speed,speed_acc\n# working={}\n", f.readText(Charsets.UTF_8))
    }

    @Test
    fun takesOnlyALowerCaseKeyAndOneLineOfJson() {
        assertTrue(Notes.valid("working", "{}"))
        assertTrue(Notes.valid("gap_seconds", "1"))
        assertFalse(Notes.valid("Working", "{}"))
        assertFalse(Notes.valid("work ing", "{}"))
        assertFalse(Notes.valid("../end", "{}"))
        assertFalse(Notes.valid("working", "{\n}"))
        assertFalse(Notes.valid("working", ""))
    }
}
