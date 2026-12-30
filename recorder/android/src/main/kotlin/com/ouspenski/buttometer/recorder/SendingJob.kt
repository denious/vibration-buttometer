package com.ouspenski.buttometer.recorder

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Process
import android.util.Log
import java.io.File
import java.net.HttpURLConnection
import kotlin.concurrent.thread

/**
 * Where the system gives [Sending] its rounds: with a network, whether the app is open, closed or swiped away and the
 * device locked. It holds the device awake for as long as a round takes.
 *
 * Android has three ways to send in the background. This one, a job of `JobScheduler`'s, shows no notification and
 * asks for one permission, ACCESS_NETWORK_STATE, for waiting until there is a network. WorkManager runs on the same
 * jobs and adds a library, a database and permissions of its own, and before Android 12 its expedited work is a
 * foreground service with a notification. A user-initiated data transfer job, made for long uploads, has to show a
 * notification. What this way gives up is time: the system may stop a job after some minutes, and the drive then goes
 * again from its start.
 */
class SendingJob : JobService() {
    private var stop: Cancel? = null

    override fun onStartJob(params: JobParameters): Boolean {
        val stop = Cancel().also { this.stop = it }
        // The network the system picked for the job, which need not be the one a plain connection would take.
        val network = if (Build.VERSION.SDK_INT >= 28) params.network else null
        thread(name = "sending") {
            // The samples of a drive being recorded come before an earlier drive's sending.
            if (RecorderService.current != null) Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
            val sending = on(this)
            val next = sending.round(stop, HttpUploads { url -> (network?.openConnection(url) ?: url.openConnection()) as HttpURLConnection })
            if (next != Next.Stopped) jobFinished(params, next == Next.Again)
            // Only now: scheduled any sooner, it would stop the job that is still under way.
            if (next is Next.After) sending.wake()
        }
        return true
    }

    /** The system wants the job over: its time is up, or the network went. It starts again by itself. */
    override fun onStopJob(params: JobParameters): Boolean {
        // Closing a connection is network work, which this thread, the main one, may not do.
        stop?.let { thread { it.ask() } }
        return true
    }

    companion object {
        /** The one job there is, and its number in `adb shell cmd jobscheduler run`. */
        private const val JOB = 1
        private const val TAG = "Sending"

        @Volatile private var one: Sending? = null

        /** The process's one [Sending], made when first asked for, which reads what was written down before. */
        fun on(context: Context): Sending = one ?: synchronized(this) { one ?: make(context.applicationContext).also { one = it } }

        private fun make(app: Context): Sending {
            val signal = Signal(app)
            val sending = Sending(
                recordings = File(app.filesDir, "recordings"),
                results = File(app.filesDir, "results"),
                folder = File(app.filesDir, "sending"),
                cache = File(app.cacheDir, "sending"),
                keepsRecordings = Recordings.keptBy(app.applicationInfo.flags),
                running = { RecorderService.current?.file?.name },
                jobs = { schedule(app, it) },
                signal = { signal.there },
                log = { what, e -> Log.w(TAG, what, e) },
            )
            signal.watch(sending::signalChanged)
            return sending
        }

        /**
         * Asks for the job, in the place of one asked for before. At once, it is expedited where the version has that, so
         * that a locked device doesn't put it off; the system refuses one from an app that has used up its share of
         * them, and a plain job goes in its place. One for later is always plain, since an expedited one can't be delayed.
         */
        private fun schedule(context: Context, afterMs: Long) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            fun job() = JobInfo.Builder(JOB, ComponentName(context, SendingJob::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            if (afterMs == 0L && Build.VERSION.SDK_INT >= 31 && jobs.schedule(job().setExpedited(true).build()) == JobScheduler.RESULT_SUCCESS) return
            val plain = job()
            if (afterMs > 0) plain.setMinimumLatency(afterMs)
            if (Build.VERSION.SDK_INT >= 33) plain.setPriority(JobInfo.PRIORITY_HIGH)
            check(jobs.schedule(plain.build()) == JobScheduler.RESULT_SUCCESS) { "A plain job was refused" }
        }
    }

    /** Whether there is a network that leads out, as the job asks for one, for as long as the process runs. */
    private class Signal(app: Context) : ConnectivityManager.NetworkCallback() {
        private val networks = app.getSystemService(ConnectivityManager::class.java)
        private var changed: () -> Unit = {}

        @Volatile var there = networks.getNetworkCapabilities(networks.activeNetwork)?.let(::leadsOut) ?: false
            private set

        fun watch(changed: () -> Unit) {
            this.changed = changed
            networks.registerDefaultNetworkCallback(this)
        }

        override fun onCapabilitiesChanged(network: Network, can: NetworkCapabilities) = say(leadsOut(can))

        override fun onLost(network: Network) = say(false)

        private fun leadsOut(can: NetworkCapabilities) =
            can.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && can.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)

        /** Each change of a network's strength comes this way too, and says nothing new. */
        private fun say(now: Boolean) {
            if (now == there) return
            there = now
            changed()
        }
    }
}
