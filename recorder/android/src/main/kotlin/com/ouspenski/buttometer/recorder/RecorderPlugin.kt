package com.ouspenski.buttometer.recorder

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.LocationManager
import android.net.Uri
import android.os.Handler
import android.os.HandlerThread
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Logger
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile

@CapacitorPlugin(
    name = "Recorder",
    permissions = [
        Permission(alias = "location", strings = [Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION]),
    ],
)
class RecorderPlugin : Plugin() {

    /**
     * The recordings' folder, in the storage only this app can reach. They were in the app's folder on the shared
     * storage before, where a USB cable reaches them: whatever is still there moves over the first time the folder is
     * asked for. Every call comes on the plugins' own thread, so none waits on the screen's.
     */
    private val dir: File by lazy {
        // The copy an earlier version made to share.
        File(context.cacheDir, "share").deleteRecursively()
        File(context.filesDir, "recordings").also { here ->
            context.getExternalFilesDir("recordings")?.let { before ->
                Recordings.moveOver(before, here) { name, e -> Logger.error("Recorder", "Couldn't move $name over", e) }
            }
        }
    }

    /** What sends the recordings and keeps their results, with this page open or not; while it is open it hears every change. */
    private val sendingHere = lazy {
        // First of all the recordings are where it looks for them.
        dir.mkdirs()
        SendingJob.on(context).also { it.listen(sayDrives) }
    }
    private val sending by sendingHere
    private val sayDrives: () -> Unit = { notifyListeners("sendings", drivesObject()) }

    /** The app is in front again: what waits for a later try gets one now. */
    override fun handleOnResume() {
        super.handleOnResume()
        if (sendingHere.isInitialized()) execute { sending.wake() }
    }

    override fun handleOnDestroy() {
        if (sendingHere.isInitialized()) sending.unlisten(sayDrives)
        super.handleOnDestroy()
    }

    /** The server's address, or none, and whether drives may be kept; then whatever waits is sent. */
    @PluginMethod
    fun setSending(call: PluginCall) {
        try {
            sending.set(call.getString("address"), call.getBoolean("keep") ?: false)
        } catch (e: IOException) {
            call.reject("The setting couldn't be saved.", "WRITE_FAILED", e)
            return
        }
        call.resolve()
    }

    /** Sends a finished recording, or sends it again. */
    @PluginMethod
    fun send(call: PluginCall) {
        val asked = try {
            sending.send(call.getString("file") ?: "", call.getString("id"))
        } catch (e: IOException) {
            call.reject("The drive couldn't be written down as to be sent.", "WRITE_FAILED", e)
            return
        }
        when (asked) {
            Sending.Asked.WAITS -> call.resolve()
            Sending.Asked.NO_RECORDING -> call.reject("That recording is already gone from this device.", "NO_RECORDING")
            Sending.Asked.RECORDING -> call.reject("That recording is still running. Stop it first.", "RECORDING")
            Sending.Asked.NO_ID -> call.reject("A recording whose name isn't an ID needs one: 32 hex digits.", "NO_ID")
        }
    }

    /** Every drive sent or to be sent whose result isn't kept yet. */
    @PluginMethod
    fun sendings(call: PluginCall) = call.resolve(drivesObject())

    private fun drivesObject(): JSObject {
        val drives = JSArray()
        for (told in sending.drives()) {
            val drive = JSObject().put("file", told.file).put("state", told.state)
            told.why?.let { drive.put("why", it.word) }
            told.percent?.let { drive.put("share", it / 100.0) }
            drives.put(drive)
        }
        return JSObject().put("drives", drives)
    }

    /** Keeps a drive's result, and then, in a store build, deletes its recording. */
    @PluginMethod
    fun keepResult(call: PluginCall) {
        val text = call.getString("text")
        if (text == null) {
            call.reject("There is no result to keep.", "WRITE_FAILED")
            return
        }
        val gone = try {
            sending.keepResult(call.getString("file") ?: "", text)
        } catch (e: IOException) {
            call.reject(if (Fault.isOutOfSpace(e)) "The device is too full to keep the result." else "Couldn't keep the result.", "WRITE_FAILED", e)
            return
        }
        call.resolve(JSObject().put("recording", if (gone) "deleted" else "kept"))
    }

    @PluginMethod
    fun result(call: PluginCall) {
        val text = try {
            sending.result(call.getString("file") ?: "")
        } catch (e: IOException) {
            call.reject("Couldn't read the result.", "READ_FAILED", e)
            return
        }
        call.resolve(JSObject().put("text", text ?: JSONObject.NULL))
    }

    /** Deletes all there is of a drive for good: its recording, its result and what is known of its sending. */
    @PluginMethod
    fun deleteDrive(call: PluginCall) = when (sending.delete(call.getString("file") ?: "")) {
        Recordings.Deleted.DELETED -> call.resolve()
        Recordings.Deleted.NO_RECORDING -> call.reject("That recording is already gone from this device.", "NO_RECORDING")
        Recordings.Deleted.RECORDING -> call.reject("That recording is still running. Stop it first.", "RECORDING")
        Recordings.Deleted.FAILED -> call.reject("Couldn't delete the recording.", "DELETE_FAILED")
    }

    /** Starts a recording, asking for location first: GPS speed is half of what a drive needs. */
    @PluginMethod
    fun start(call: PluginCall) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAliases(arrayOf("location"), call, "afterPermissions")
            return
        }
        begin(call)
    }

    @PermissionCallback
    private fun afterPermissions(call: PluginCall) {
        // The alias counts as granted only with both: "Approximate" at the prompt leaves fine location
        // out, and GPS speed needs it.
        if (getPermissionState("location") != PermissionState.GRANTED) {
            val approximate = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) ==
                PackageManager.PERMISSION_GRANTED
            if (approximate) {
                call.reject("Approximate location can't measure speed.", "LOCATION_APPROXIMATE")
            } else {
                call.reject("Precise location is required to measure speed.", "LOCATION_DENIED")
            }
            return
        }
        begin(call)
    }

    /**
     * Asks for precise location without starting, from the app's page that explains it: resolves `granted`,
     * `approximate` or `denied`, whatever the answer.
     */
    @PluginMethod
    fun askLocation(call: PluginCall) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            call.resolve(JSObject().put("location", "granted"))
            return
        }
        requestPermissionForAliases(arrayOf("location"), call, "afterAsking")
    }

    @PermissionCallback
    private fun afterAsking(call: PluginCall) {
        val state = when {
            getPermissionState("location") == PermissionState.GRANTED -> "granted"
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) ==
                PackageManager.PERMISSION_GRANTED -> "approximate"
            else -> "denied"
        }
        call.resolve(JSObject().put("location", state))
    }

    private fun begin(call: PluginCall) {
        if (RecorderService.current != null) {
            call.reject("A recording is already running.", "ALREADY_RECORDING")
            return
        }
        val locations = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        if (!locations.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            call.reject("Location is turned off on this device.", "LOCATION_OFF")
            return
        }
        dir.mkdirs()
        // More than the floor only when asked, for seeing this refusal on a phone with room to spare.
        val spaceNeeded = maxOf(call.getLong("spaceNeededBytes") ?: 0L, RecordingSession.SPACE_NEEDED_BYTES)
        if (dir.usableSpace < spaceNeeded) {
            call.reject("Recording needs ${spaceNeeded / 1_000_000} MB of free space on this device.", "NO_SPACE")
            return
        }
        // Shorter than the cap only when asked, for checking the limit without a half-hour wait.
        val limitSeconds = (call.getDouble("limitSeconds") ?: RecordingSession.LIMIT_SECONDS)
            .coerceIn(1.0, RecordingSession.LIMIT_SECONDS)
        val profile = call.getObject("profile")?.let { toMap(it) }
        val version = try {
            context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: ""
        } catch (e: Exception) {
            ""
        }
        val session = try {
            RecordingSession.start(context, dir, profile, version, limitSeconds)
        } catch (e: Exception) {
            // The real error goes to the log with the call; the screen gets the sentence.
            call.reject(if (Fault.isOutOfSpace(e)) Fault.OUT_OF_SPACE else Fault.OPEN_FAILED, "OPEN_FAILED", e)
            return
        }
        if (session == null) {
            call.reject("This device has no accelerometer.", "NO_SENSOR")
            return
        }
        try {
            RecorderService.start(context, session)
        } catch (e: Exception) {
            call.reject(Fault.OPEN_FAILED, "OPEN_FAILED", e)
            return
        }
        call.resolve(JSObject().put("file", session.file.name))
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        val last = RecorderService.stop(context)
        if (last == null) {
            call.reject("Nothing is recording.", "NOT_RECORDING")
            return
        }
        call.resolve(statusObject(last))
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val session = RecorderService.current
        call.resolve(statusObject(session?.status() ?: RecorderService.last ?: RecordingSession.Status.EMPTY))
    }

    /**
     * The recordings on the phone, newest first, with what each one's `end` note says; for one cut off
     * before its `end`, what its last `progress` note says, marked `cutOff`. One whose `error` note is a full
     * device's is marked `failure` `space`.
     */
    @PluginMethod
    fun list(call: PluginCall) {
        val running = RecorderService.current?.file?.name
        val files = dir.listFiles { f -> f.isFile && f.name.endsWith(".csv") }.orEmpty().sortedByDescending { it.lastModified() }
        val out = JSArray()
        for (f in files) {
            val recording = f.name == running
            val item = JSObject().put("file", f.name).put("bytes", f.length()).put("recording", recording)
            if (!recording) {
                val end = lastNote(f, "end")
                val note = end ?: lastNote(f, "progress")
                note?.let {
                    for (key in listOf("samples", "gps", "seconds", "rate_hz", "gaps", "gap_seconds", "stopped")) {
                        if (it.has(key)) item.put(camel(key), it.get(key))
                    }
                }
                item.put("cutOff", end == null)
                lastNote(f, "error")?.let { if (Fault.notesOutOfSpace(it.toString())) item.put("failure", "space") }
            }
            out.put(item)
        }
        call.resolve(JSObject().put("recordings", out).put("folder", dir.absolutePath))
    }

    /**
     * Adds a note at the end of a finished recording: `key` a lower-case
     * name, `value` one line of JSON. Refuses the recording in progress and any name that isn't a file
     * in the recordings folder.
     */
    @PluginMethod
    fun addNote(call: PluginCall) {
        val name = call.getString("file") ?: ""
        val key = call.getString("key") ?: ""
        val value = call.getString("value") ?: ""
        val f = Recordings.find(dir, name)
        if (f == null) {
            call.reject("That recording is already gone from this device.", "NO_RECORDING")
            return
        }
        if (name == RecorderService.current?.file?.name) {
            call.reject("That recording is still running.", "RECORDING")
            return
        }
        if (!Notes.valid(key, value)) {
            call.reject("A note is a lower-case name and one line of JSON.", "BAD_NOTE")
            return
        }
        try {
            Notes.append(f, key, value)
        } catch (e: Exception) {
            call.reject(if (Fault.isOutOfSpace(e)) "The device is too full to add to the recording." else "Couldn't add to the recording.", "WRITE_FAILED", e)
            return
        }
        call.resolve()
    }

    /**
     * Opens an address outside the app: a page in the device's browser, a `mailto:` in its mail app. Resolves with
     * whether anything on the device opened it, which the web view's own links never say.
     */
    @PluginMethod
    fun openOutside(call: PluginCall) {
        val url = Uri.parse(call.getString("url") ?: "")
        // SENDTO is answered by mail apps and nothing else.
        val intent = if (url.scheme == "mailto") Intent(Intent.ACTION_SENDTO, url) else Intent(Intent.ACTION_VIEW, url)
        val opened = try {
            activity.startActivity(intent)
            true
        } catch (e: ActivityNotFoundException) {
            false
        }
        call.resolve(JSObject().put("opened", opened))
    }

    /** Reads the accelerometer at its fastest for `seconds` and resolves with the rate it got. */
    @PluginMethod
    fun measureRate(call: PluginCall) {
        val seconds = call.getDouble("seconds") ?: 2.0
        val manager = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        val sensor = manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
        if (sensor == null) {
            call.resolve(rateReading(null, emptyList()))
            return
        }
        val timestampsNs = ArrayList<Long>(4096)
        val thread = HandlerThread("recorder-rate").apply { start() }
        val handler = Handler(thread.looper)
        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                timestampsNs.add(event.timestamp)
            }

            override fun onAccuracyChanged(sensor: Sensor, accuracy: Int) = Unit
        }
        manager.registerListener(listener, sensor, 0, handler)
        handler.postDelayed({
            manager.unregisterListener(listener)
            thread.quitSafely()
            call.resolve(rateReading(sensor, timestampsNs))
        }, (seconds * 1000).toLong())
    }

    private fun rateReading(sensor: Sensor?, timestampsNs: List<Long>): JSObject = JSObject().apply {
        put("sensor", sensor?.name ?: "")
        put("vendor", sensor?.vendor ?: "")
        put("minDelayUs", sensor?.minDelay ?: 0)
        put("samples", timestampsNs.size)
        put("seconds", Rate.spanSeconds(timestampsNs))
        put("rateHz", Rate.hz(timestampsNs))
    }

    private fun statusObject(s: RecordingSession.Status): JSObject = JSObject().apply {
        put("recording", s.recording)
        put("file", s.file)
        put("seconds", s.seconds)
        put("samples", s.samples)
        put("rateHz", s.rateHz)
        put("gaps", s.gaps)
        put("gapSeconds", s.gapSeconds)
        put("gpsFixes", s.gpsFixes)
        put("gpsFresh", s.gpsFresh)
        put("speed", if (s.speed.isNaN()) JSONObject.NULL else s.speed.toDouble())
        put("speedAcc", if (s.speedAcc.isNaN()) JSONObject.NULL else s.speedAcc.toDouble())
        put("error", s.error ?: JSONObject.NULL)
        put("stopped", s.stopped ?: JSONObject.NULL)
        put("locationOn", s.locationOn)
        put("limitSeconds", s.limitSeconds)
    }

    /**
     * The last whole `# key=` note in the file's tail. The tail holds more than 30 s of rows, so it reaches
     * back past the last `progress` note; a note torn by a crash doesn't parse and the one before it is used.
     */
    private fun lastNote(f: File, key: String): JSONObject? = try {
        RandomAccessFile(f, "r").use { raf ->
            val n = minOf(raf.length(), TAIL_BYTES)
            raf.seek(raf.length() - n)
            val bytes = ByteArray(n.toInt())
            raf.readFully(bytes)
            val prefix = "# $key="
            String(bytes, Charsets.UTF_8).lines().asReversed().asSequence()
                .filter { it.startsWith(prefix) }
                .firstNotNullOfOrNull { runCatching { JSONObject(it.removePrefix(prefix)) }.getOrNull() }
        }
    } catch (e: Exception) {
        null
    }

    private companion object {
        /** About a minute of rows at 400 samples a second: twice the `progress` note's half minute. */
        const val TAIL_BYTES = 1L shl 20
    }

    private fun camel(key: String) = key.split('_').mapIndexed { i, p -> if (i == 0) p else p.replaceFirstChar { it.uppercase() } }.joinToString("")

    private fun toMap(o: JSONObject): Map<String, Any?> =
        o.keys().asSequence().associateWith { k ->
            when (val v = o.get(k)) {
                JSONObject.NULL -> null
                is JSONObject -> toMap(v)
                else -> v
            }
        }
}
