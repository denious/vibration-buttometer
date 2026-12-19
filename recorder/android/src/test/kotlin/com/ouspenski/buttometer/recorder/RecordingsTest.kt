package com.ouspenski.buttometer.recorder

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.security.SecureRandom

class RecordingsTest {
    private fun folder(): File = Files.createTempDirectory("recordings").toFile().apply { deleteOnExit() }

    private fun recording(dir: File, name: String): File = File(dir, name).apply {
        writeText("# vibration-buttometer recording\n# format=1\n", Charsets.UTF_8)
        deleteOnExit()
    }

    @Test
    fun namesARecordingBy128RandomBits() {
        val random = SecureRandom()
        val names = List(1000) { Recordings.newName(random) }
        for (name in names) assertTrue(name, Regex("[0-9a-f]{32}\\.csv").matches(name))
        assertEquals(names.size, names.toSet().size)
    }

    @Test
    fun deletesAFinishedRecording() {
        val dir = folder()
        val f = recording(dir, "1a2b3c4d.csv")
        val other = recording(dir, "5e6f7a8b.csv")
        assertEquals(Recordings.Deleted.DELETED, Recordings.delete(dir, "1a2b3c4d.csv", null))
        assertFalse(f.exists())
        assertTrue(other.exists())
    }

    @Test
    fun movesEveryRecordingOverWithItsTime() {
        val from = folder()
        val to = File(folder(), "recordings")
        val f = recording(from, "1a2b3c4d.csv").apply { setLastModified(1_700_000_000_000) }
        recording(from, "5e6f7a8b.csv")
        recording(from, "notes.txt")
        val text = f.readText(Charsets.UTF_8)
        Recordings.moveOver(from, to) { name, e -> throw AssertionError(name, e) }
        assertEquals(listOf("1a2b3c4d.csv", "5e6f7a8b.csv"), to.list()!!.sorted())
        assertEquals(text, File(to, "1a2b3c4d.csv").readText(Charsets.UTF_8))
        assertEquals(1_700_000_000_000, File(to, "1a2b3c4d.csv").lastModified())
        assertEquals(listOf("notes.txt"), from.list()!!.toList())
        // Again, with nothing left to move, nothing changes.
        Recordings.moveOver(from, to) { name, e -> throw AssertionError(name, e) }
        assertEquals(2, to.list()!!.size)
    }

    @Test
    fun leavesARecordingItCannotMoveWhereItIs() {
        val from = folder()
        val f = recording(from, "1a2b3c4d.csv")
        // A file where the folder should be: nothing can be copied into it.
        val to = recording(folder(), "recordings.csv")
        val failed = mutableListOf<String>()
        Recordings.moveOver(from, to) { name, _ -> failed.add(name) }
        assertEquals(listOf("1a2b3c4d.csv"), failed)
        assertTrue(f.exists())
    }

    @Test
    fun refusesTheRecordingInProgress() {
        val dir = folder()
        val f = recording(dir, "1a2b3c4d.csv")
        assertEquals(Recordings.Deleted.RECORDING, Recordings.delete(dir, "1a2b3c4d.csv", "1a2b3c4d.csv"))
        assertTrue(f.exists())
    }

    @Test
    fun refusesAnythingButARecordingInTheFolder() {
        val dir = folder()
        val inner = File(dir, "inner").apply { mkdir() }
        recording(inner, "1a2b3c4d.csv")
        val outside = recording(dir.parentFile, "outside-${dir.name}.csv")
        recording(dir, "notes.txt")
        for (name in listOf("", "missing.csv", "inner/1a2b3c4d.csv", "../${outside.name}", "notes.txt", "inner")) {
            assertEquals(name, Recordings.Deleted.NO_RECORDING, Recordings.delete(dir, name, null))
        }
        assertTrue(outside.exists())
        assertTrue(File(inner, "1a2b3c4d.csv").exists())
        assertTrue(File(dir, "notes.txt").exists())
    }
}
