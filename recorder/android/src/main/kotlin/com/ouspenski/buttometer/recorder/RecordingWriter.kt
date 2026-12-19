package com.ouspenski.buttometer.recorder

import java.io.Writer
import java.util.Locale

/**
 * Writes the recording format, version 1 (docs/recording-format.md), as the samples arrive.
 * Times go in as the sensor's nanoseconds and come out as seconds from [startNs]; anything
 * from before Start is left out. No clock time and no position is ever written.
 * Every call is synchronized, so a crash on another thread can still leave its note.
 */
class RecordingWriter(private val out: Writer, private val startNs: Long) {
    private var opened = false
    private var closed = false

    /** The opening notes, in order, then the column row. Each value is written as JSON. */
    @Synchronized
    fun begin(notes: Map<String, Any?>) {
        check(!opened) { "begin() once" }
        out.write(FIRST_LINE)
        out.write("\n")
        writeNote("format", FORMAT_VERSION)
        for ((key, value) in notes) writeNote(key, value)
        out.write(COLUMNS)
        out.write("\n")
        opened = true
    }

    /** One accelerometer sample in m/s². Returns false for a sample from before Start, which isn't written. */
    @Synchronized
    fun sample(timestampNs: Long, x: Float, y: Float, z: Float): Boolean {
        check(opened) { "begin() first" }
        if (closed || timestampNs < startNs) return false
        out.write(seconds(timestampNs))
        out.write(String.format(Locale.ROOT, ",%.5f,%.5f,%.5f,,\n", x, y, z))
        return true
    }

    /** One GPS fix: speed and its accuracy in m/s, the accuracy null when the phone gives none. */
    @Synchronized
    fun gps(timestampNs: Long, speed: Float, speedAccuracy: Float?): Boolean {
        check(opened) { "begin() first" }
        if (closed || timestampNs < startNs) return false
        out.write(seconds(timestampNs))
        out.write(String.format(Locale.ROOT, ",,,,%.2f,", speed))
        if (speedAccuracy != null) out.write(String.format(Locale.ROOT, "%.2f", speedAccuracy))
        out.write("\n")
        return true
    }

    /**
     * A note between the rows, written through to the file at once: `progress` while recording,
     * `error` when something fails. A reader keeps the last of each.
     */
    @Synchronized
    fun note(key: String, value: Any?) {
        if (closed) return
        writeNote(key, value)
        out.flush()
    }

    /** The closing note, written at Stop. */
    @Synchronized
    fun end(summary: Map<String, Any?>) = note("end", summary)

    @Synchronized
    fun flush() {
        if (!closed) out.flush()
    }

    @Synchronized
    fun close() {
        if (closed) return
        closed = true
        out.close()
    }

    private fun writeNote(key: String, value: Any?) {
        out.write("# ")
        out.write(key)
        out.write("=")
        out.write(Json.write(value))
        out.write("\n")
    }

    /**
     * Seconds from Start in whole nanoseconds, the sensor's own unit: nothing is rounded away, so a reader
     * that resamples onto the median interval reads the file exactly as the phone measured it (data.md).
     */
    fun seconds(timestampNs: Long): String {
        val ns = timestampNs - startNs
        return String.format(Locale.ROOT, "%d.%09d", ns / 1_000_000_000L, ns % 1_000_000_000L)
    }

    companion object {
        const val FIRST_LINE = "# vibration-buttometer recording"
        const val FORMAT_VERSION = 1
        const val COLUMNS = "t,ax,ay,az,speed,speed_acc"
    }
}
