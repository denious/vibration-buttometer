package com.ouspenski.buttometer.recorder

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.io.StringWriter

/**
 * The writer against the shared example, `fixtures/recording-v1.csv`, which every
 * reader's tests read. To write the example afresh after a deliberate change to the format, run the tests
 * with the environment variable UPDATE_FIXTURES=1, and check the difference before committing it.
 */
class RecordingWriterTest {
    private val fixture = File("../../fixtures/recording-v1.csv")

    /** The example drive: eight samples with one gap, two GPS fixes, one sample from before Start. */
    private fun example(): String {
        val startNs = 1_000_000_000L
        val out = StringWriter()
        val w = RecordingWriter(out, startNs)
        val counter = SampleCounter(2500)
        w.begin(
            linkedMapOf(
                "app" to linkedMapOf("name" to "Vibration Buttometer", "version" to "0.0.1"),
                "phone" to linkedMapOf("maker" to "Google", "model" to "Pixel 9", "android" to "17"),
                "sensor" to linkedMapOf("name" to "ICM45631 Accelerometer", "vendor" to "Invensense", "min_delay_us" to 2500, "asked_us" to 0),
                "profile" to linkedMapOf("layout" to "rear", "tire" to "LT245/75R16", "axle" to 4.1, "cylinders" to 8),
            ),
        )
        assertFalse("a sample from before Start is left out", w.sample(startNs - 1_000, 0f, 9.8f, 0f))
        val offsetsNs = longArrayOf(0, 2_478_000, 4_956_000, 7_434_000, 9_912_000, 50_000_000, 52_478_000, 54_956_000)
        var gps = 0
        for ((i, dt) in offsetsNs.withIndex()) {
            val x = -0.87508f + 0.01f * i
            assertTrue(w.sample(startNs + dt, x, 9.13014f - 0.002f * i, 2.46229f + 0.003f * i))
            counter.add(startNs + dt)
            if (i == 1 && w.gps(startNs + 3_000_000, 13.41f, 0.38f)) gps++
            if (i == 4) w.note("progress", linkedMapOf("at" to 0.009912, "samples" to counter.samples, "gps" to gps, "gaps" to counter.gaps))
            if (i == 5 && w.gps(startNs + 51_000_000, 13.5f, null)) gps++
        }
        w.end(
            linkedMapOf(
                "samples" to counter.samples,
                "gps" to gps,
                "seconds" to counter.seconds,
                "rate_hz" to counter.rateHz,
                "gaps" to counter.gaps,
                "gap_seconds" to counter.gapNs / 1e9,
                "stopped" to "stop",
            ),
        )
        return out.toString()
    }

    @Test
    fun writesTheSharedExample() {
        val text = example()
        if (System.getenv("UPDATE_FIXTURES") == "1") {
            fixture.parentFile.mkdirs()
            fixture.writeText(text, Charsets.UTF_8)
        }
        assertTrue("the shared example is missing: run once with UPDATE_FIXTURES=1", fixture.exists())
        assertEquals(fixture.readText(Charsets.UTF_8), text)
    }

    @Test
    fun opensWithTheFirstLineAndTheVersion() {
        val lines = example().lines()
        assertEquals("# vibration-buttometer recording", lines[0])
        assertEquals("# format=1", lines[1])
        assertTrue(lines.contains("t,ax,ay,az,speed,speed_acc"))
        assertTrue(lines.last { it.isNotEmpty() }.startsWith("# end={\"samples\":8,\"gps\":2,"))
    }

    @Test
    fun writesNotesBetweenTheRowsAndNothingAfterClose() {
        val out = StringWriter()
        val w = RecordingWriter(out, 0)
        w.begin(emptyMap())
        w.sample(1_000, 0f, 9.8f, 0f)
        w.note("error", linkedMapOf("at" to 0.5, "where" to "sensor", "what" to "java.io.IOException", "message" to "No space left"))
        w.close()
        w.note("progress", linkedMapOf("at" to 1.0))
        assertFalse(w.sample(2_000, 0f, 9.8f, 0f))
        val lines = out.toString().lines().filter { it.isNotEmpty() }
        assertEquals(
            """# error={"at":0.5,"where":"sensor","what":"java.io.IOException","message":"No space left"}""",
            lines.last(),
        )
    }

    @Test
    fun writesTimesFromStartAndFixesWithoutPosition() {
        val lines = example().lines()
        assertEquals("0.000000000,-0.87508,9.13014,2.46229,,", lines.first { it.startsWith("0.000000000,") })
        assertTrue(lines.contains("0.003000000,,,,13.41,0.38"))
        assertTrue(lines.contains("0.051000000,,,,13.50,"))
        assertTrue(lines.contains("0.054956000,-0.80508,9.11614,2.48329,,"))
    }
}
