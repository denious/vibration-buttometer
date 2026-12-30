package com.ouspenski.buttometer.recorder

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Keeps a recording alive with the screen off: a foreground service with a notification, holding a
 * partial wake lock so the processor keeps taking samples. The session does the recording.
 */
class RecorderService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (current == null) {
            stopSelf()
            return START_NOT_STICKY
        }
        val type = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(), type)
        if (wakeLock == null) {
            val power = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "buttometer:recording").apply {
                setReferenceCounted(false)
                acquire(MAX_RECORDING_MS)
            }
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        // Stopped by the system rather than by Stop: close the file with a note saying so.
        current?.let { session ->
            current = null
            last = session.stop("ended")
        }
        wakeLock?.release()
        wakeLock = null
        super.onDestroy()
    }

    private fun notification(): Notification {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL, "Recording a drive", NotificationManager.IMPORTANCE_LOW),
            )
        }
        val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
            PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle("Recording a drive")
            .setContentText("Park, then tap Stop.")
            .setOngoing(true)
            .setContentIntent(open)
            .build()
    }

    companion object {
        private const val CHANNEL = "recording"
        private const val NOTIFICATION_ID = 1
        /** The wake lock's own limit: the recording's, with five minutes' margin. */
        private const val MAX_RECORDING_MS = ((RecordingSession.LIMIT_SECONDS + 5 * 60) * 1000).toLong()

        /** The drive being recorded, if any. */
        @Volatile var current: RecordingSession? = null
            private set

        /** How the last recording in this process ended, for the check screen after the fact. */
        @Volatile var last: RecordingSession.Status? = null
            private set

        private var crashNoteSet = false

        /**
         * Starts recording: the session first, so the call can fail plainly, then the service that keeps it alive.
         * Throws when Android refuses the service, as it does behind the lock screen, and leaves nothing of the
         * recording.
         */
        fun start(context: Context, session: RecordingSession) {
            current = session
            last = null
            noteCrashes()
            val app = context.applicationContext
            val sending = SendingJob.on(app)
            sending.recording(session.file.name)
            try {
                ContextCompat.startForegroundService(context, Intent(context, RecorderService::class.java))
            } catch (e: Exception) {
                session.stop("error")
                sending.neverBegan(session.file.name)
                current = null
                throw e
            }
            session.whenFinished { status ->
                // A recording that ends on its own, at the limit or on a failure, takes the service with it.
                if (current === session) {
                    current = null
                    last = status
                    app.stopService(Intent(app, RecorderService::class.java))
                }
                // Stop and the system's own stop come this way too, before Stop's call is answered.
                sending.ended(session.file.name)
            }
        }

        /** If the app crashes mid-recording, the file gets an `error` note before the process ends. */
        @Synchronized
        private fun noteCrashes() {
            if (crashNoteSet) return
            crashNoteSet = true
            val previous = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler { thread, e ->
                current?.noteCrash(e)
                previous?.uncaughtException(thread, e)
            }
        }

        /** Stops the drive being recorded, if any, and the service with it. */
        fun stop(context: Context): RecordingSession.Status? {
            val session = current ?: return null
            current = null
            val status = session.stop("stop")
            last = status
            context.stopService(Intent(context, RecorderService::class.java))
            return status
        }
    }
}
