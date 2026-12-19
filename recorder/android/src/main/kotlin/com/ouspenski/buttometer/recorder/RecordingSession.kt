package com.ouspenski.buttometer.recorder

import android.annotation.SuppressLint
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import java.io.BufferedWriter
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStreamWriter
import java.security.SecureRandom
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * One drive being recorded: the accelerometer at its fastest and GPS speed, written to one file as they
 * arrive, on a thread of its own so a slow or sleeping screen never costs a sample.
 */
class RecordingSession private constructor(
    val file: File,
    private val sensorManager: SensorManager,
    private val locationManager: LocationManager?,
    private val sensor: Sensor,
    private val thread: HandlerThread,
    private val writer: RecordingWriter,
    private val startNs: Long,
    private val limitNs: Long,
) {
    private val handler = Handler(thread.looper)
    private val counter = SampleCounter(sensor.minDelay)

    /** Whether the phone's location is switched on; the check screen says so when it isn't. */
    @Volatile private var locationOn = locationManager?.isProviderEnabled(LocationManager.GPS_PROVIDER) ?: false

    // Read from the plugin's thread; written only on this session's thread. Until the first second's
    // samples are in, it already says recording, so a status asked for right after Start isn't blank.
    @Volatile private var snapshot = Status.EMPTY.copy(
        recording = true,
        file = file.name,
        locationOn = locationOn,
        limitSeconds = limitNs / 1e9,
    )
    @Volatile private var running = true
    @Volatile private var stopped: String? = null
    /** Told once the recording has ended, however it ended; set and called on this session's thread. */
    private var onFinished: ((Status) -> Unit)? = null
    private var gpsFixes = 0
    private var lastFixNs = 0L
    private var lastSpeed = Float.NaN
    private var lastSpeedAcc = Float.NaN
    private var lastFlushNs = startNs
    private var lastProgressNs = startNs
    @Volatile private var error: String? = null

    private val sensorListener = object : SensorEventListener {
        override fun onSensorChanged(event: SensorEvent) {
            if (!running) return
            try {
                if (writer.sample(event.timestamp, event.values[0], event.values[1], event.values[2])) {
                    counter.add(event.timestamp)
                }
                if (event.timestamp - lastFlushNs > FLUSH_NS) {
                    writer.flush()
                    lastFlushNs = event.timestamp
                    snapshot = status(event.timestamp)
                }
                if (event.timestamp - lastProgressNs > PROGRESS_NS) {
                    lastProgressNs = event.timestamp
                    writer.note("progress", progress(event.timestamp))
                }
                if (event.timestamp - startNs >= limitNs) finish("limit")
            } catch (e: Exception) {
                fail("sensor", e)
            }
        }

        override fun onAccuracyChanged(sensor: Sensor, accuracy: Int) = Unit
    }

    private val locationListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            if (!running || !location.hasSpeed()) return
            try {
                val acc = if (Build.VERSION.SDK_INT >= 26 && location.hasSpeedAccuracy()) location.speedAccuracyMetersPerSecond else null
                if (writer.gps(location.elapsedRealtimeNanos, location.speed, acc)) {
                    gpsFixes++
                    lastFixNs = location.elapsedRealtimeNanos
                    lastSpeed = location.speed
                    lastSpeedAcc = acc ?: Float.NaN
                }
            } catch (e: Exception) {
                fail("gps", e)
            }
        }

        // Location switched off or on in the phone's settings while recording.
        override fun onProviderDisabled(provider: String) {
            locationOn = false
        }

        override fun onProviderEnabled(provider: String) {
            locationOn = true
        }

        // Abstract on Android versions before 10, so it's written out.
        @Deprecated("Deprecated in Java")
        override fun onStatusChanged(provider: String?, status: Int, extras: android.os.Bundle?) = Unit
    }

    /** The counts so far: the `progress` note every half minute, and the `end` note's body at Stop. */
    private fun progress(nowNs: Long): LinkedHashMap<String, Any?> = linkedMapOf(
        "at" to (nowNs - startNs) / 1e9,
        "samples" to counter.samples,
        "gps" to gpsFixes,
        "seconds" to counter.seconds,
        "rate_hz" to counter.rateHz,
        "gaps" to counter.gaps,
        "gap_seconds" to counter.gapNs / 1e9,
    )

    /**
     * The `error` note: where it happened, what it was and when, and its stack trace; nothing about the
     * owner. The real error lives here; the check screen shows only [Fault.describe]'s sentence.
     */
    private fun errorNote(where: String, e: Throwable): Map<String, Any?> = linkedMapOf(
        "at" to (SystemClock.elapsedRealtimeNanos() - startNs) / 1e9,
        "where" to where,
        "what" to e.javaClass.name,
        "message" to e.message?.take(300),
        "trace" to Fault.trace(e),
    )

    /** A failure while recording: noted in the file, then the recording ends there, closed with its `end` note. */
    private fun fail(where: String, e: Exception) {
        error = Fault.describe(e)
        runCatching { writer.note("error", errorNote(where, e)) }
        finish("error")
    }

    /**
     * Called from the app's crash handler, on whichever thread is going down: notes the crash in the file
     * and flushes it, best effort, before the process ends.
     */
    fun noteCrash(e: Throwable) {
        runCatching { writer.note("error", errorNote("crash", e)) }
    }

    @SuppressLint("MissingPermission") // the plugin starts a session only once location is granted
    private fun listen() {
        handler.post {
            // A period of 0 µs and no batching: every sample as soon as the sensor has it.
            sensorManager.registerListener(sensorListener, sensor, 0, 0, handler)
            locationManager?.requestLocationUpdates(LocationManager.GPS_PROVIDER, GPS_INTERVAL_MS, 0f, locationListener, thread.looper)
        }
    }

    /** What the check screen shows: rate, gaps and GPS, as of the last second. */
    fun status(): Status = snapshot

    private fun status(nowNs: Long) = Status(
        recording = running,
        file = file.name,
        seconds = (nowNs - startNs) / 1e9,
        samples = counter.samples,
        rateHz = counter.recentRateHz,
        gaps = counter.gaps,
        gapSeconds = counter.gapNs / 1e9,
        gpsFixes = gpsFixes,
        gpsFresh = lastFixNs > 0 && nowNs - lastFixNs < GPS_FRESH_NS,
        speed = lastSpeed,
        speedAcc = lastSpeedAcc,
        error = error,
        stopped = stopped,
        locationOn = locationOn,
        limitSeconds = limitNs / 1e9,
    )

    /**
     * On this session's thread: stops listening, writes the `end` note and closes the file, once. A
     * recording that ends on its own (the limit, a failure) tells [onFinished], so the service goes too.
     */
    private fun finish(how: String) {
        if (!running) return
        running = false
        stopped = how
        runCatching { sensorManager.unregisterListener(sensorListener) }
        runCatching { locationManager?.removeUpdates(locationListener) }
        val now = SystemClock.elapsedRealtimeNanos()
        runCatching { writer.end(progress(now).apply { remove("at"); put("stopped", how) }) }
            .onFailure { e -> if (error == null) error = Fault.describe(e) }
        runCatching { writer.close() }
        snapshot = status(now).copy(recording = false)
        onFinished?.invoke(snapshot)
        thread.quitSafely()
    }

    /** Calls [f] with the last status once the recording ends, at once if it already has. */
    fun whenFinished(f: (Status) -> Unit) {
        val posted = handler.post {
            if (running) onFinished = f else f(snapshot)
        }
        // The thread is gone only once the recording has ended.
        if (!posted) f(snapshot)
    }

    /** Stops listening, writes the closing note and closes the file; returns the last status. */
    fun stop(how: String): Status {
        val done = CountDownLatch(1)
        // Once the recording has ended on its own, its thread is gone and there's nothing to wait for.
        val posted = handler.post {
            finish(how)
            done.countDown()
        }
        if (posted) done.await(5, TimeUnit.SECONDS)
        thread.quitSafely()
        return snapshot
    }

    data class Status(
        val recording: Boolean,
        val file: String,
        val seconds: Double,
        val samples: Long,
        val rateHz: Double,
        val gaps: Int,
        val gapSeconds: Double,
        val gpsFixes: Int,
        val gpsFresh: Boolean,
        val speed: Float,
        val speedAcc: Float,
        /** What stopped the recording, when a failure did; null otherwise. */
        val error: String?,
        /** How it ended, as its `end` note says (`stop`, `limit`, `error`, `ended`); null while recording. */
        val stopped: String?,
        /** Whether the phone's location is switched on. */
        val locationOn: Boolean,
        /** Where the recording stops itself. */
        val limitSeconds: Double,
    ) {
        companion object {
            val EMPTY = Status(false, "", 0.0, 0, 0.0, 0, 0.0, 0, false, Float.NaN, Float.NaN, null, null, true, LIMIT_SECONDS)
        }
    }

    companion object {
        /** A recording stops itself at an hour: the road test starts cold and may run that long. */
        const val LIMIT_SECONDS = 60 * 60.0
        /** Free space Start asks for: an hour of rows is about 60 MB, so a wide margin over it. */
        const val SPACE_NEEDED_BYTES = 200_000_000L

        private const val FLUSH_NS = 1_000_000_000L
        private const val PROGRESS_NS = 30_000_000_000L
        private const val GPS_INTERVAL_MS = 500L
        private const val GPS_FRESH_NS = 3_000_000_000L

        /** Opens a new recording in [dir] and starts listening. Null when the phone has no accelerometer. */
        fun start(
            context: Context,
            dir: File,
            profile: Map<String, Any?>?,
            appVersion: String,
            limitSeconds: Double = LIMIT_SECONDS,
        ): RecordingSession? {
            val sensors = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
            val sensor = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return null
            val locations = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager?
            dir.mkdirs()
            val file = newFile(dir)
            val out = BufferedWriter(OutputStreamWriter(FileOutputStream(file), Charsets.UTF_8), 1 shl 16)
            val startNs = SystemClock.elapsedRealtimeNanos()
            val writer = RecordingWriter(out, startNs)
            writer.begin(
                linkedMapOf(
                    "app" to linkedMapOf("name" to "Vibration Buttometer", "version" to appVersion),
                    "phone" to linkedMapOf("maker" to Build.MANUFACTURER, "model" to Build.MODEL, "android" to Build.VERSION.RELEASE),
                    "sensor" to linkedMapOf(
                        "name" to sensor.name,
                        "vendor" to sensor.vendor,
                        "min_delay_us" to sensor.minDelay,
                        "asked_us" to 0,
                    ),
                    "profile" to profile,
                ),
            )
            val thread = HandlerThread("recorder").apply { start() }
            val limitNs = (limitSeconds * 1e9).toLong()
            return RecordingSession(file, sensors, locations, sensor, thread, writer, startNs, limitNs).also { it.listen() }
        }

        private fun newFile(dir: File): File {
            val random = SecureRandom()
            while (true) {
                val f = File(dir, Recordings.newName(random))
                if (!f.exists()) return f
            }
        }
    }
}
