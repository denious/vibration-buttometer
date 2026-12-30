package com.ouspenski.buttometer.recorder

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

/** Stops something from another thread: before it begins, in its middle, or after it is over, when nothing is left to stop. */
class Cancel {
    @Volatile
    var asked = false
        private set
    private var how: (() -> Unit)? = null

    fun ask() {
        val stop = synchronized(this) {
            asked = true
            how
        }
        stop?.invoke()
    }

    /** What stops the part under way now, or null once it is over. It is called at once where the stop has been asked for already. */
    fun by(stop: (() -> Unit)?) {
        val late = synchronized(this) {
            how = stop
            asked
        }
        if (late) stop?.invoke()
    }
}

/** What the server said to a drive, by the table in docs/server-calls.md. */
sealed interface Said {
    /** The server has it. */
    data object Taken : Said

    /** It won't take this drive, now or later. */
    data object Refused : Said

    /** It no longer speaks to an app this old. */
    data object TooOld : Said

    /** It isn't taking drives now; [seconds] is when to try again, null where it didn't say. */
    data class Later(val seconds: Long?) : Said

    companion object {
        private val ERRORS = mapOf(
            400 to "not-a-recording",
            404 to "not-here",
            405 to "no-such-call",
            410 to "app-too-old",
            411 to "no-length",
            413 to "too-large",
            429 to "later",
        )
        private val ERROR = Regex("\"error\"\\s*:\\s*\"([a-z-]+)\"")

        /**
         * What an answer means. The body's reason goes before the status, and one this app doesn't know, from a newer
         * server or from something in between, is a server that isn't taking drives.
         */
        fun from(status: Int, body: String, retryAfter: String?): Said {
            if (status == 202) return Taken
            val said = ERROR.find(body)?.groupValues?.get(1)?.takeIf { it in ERRORS.values }
            return when (said ?: ERRORS[status]) {
                "not-a-recording", "no-such-call", "no-length", "too-large" -> Refused
                "app-too-old" -> TooOld
                else -> Later(retryAfter?.trim()?.toLongOrNull()?.takeIf { it >= 0 })
            }
        }
    }
}

/** The one call that sends a drive, so that the rest is tested without a network. */
fun interface Uploads {
    /**
     * Sends [body] to [url] and gives what the server said. [gone] hears how many bytes have left so far. Throws an
     * [IOException] when the network fails or [cancel] is asked for.
     */
    fun put(url: String, body: File, cancel: Cancel, gone: (Long) -> Unit): Said
}

/** The call over the network, a piece at a time, on the connection that [open] makes. */
class HttpUploads(private val open: (URL) -> HttpURLConnection = { it.openConnection() as HttpURLConnection }) : Uploads {
    override fun put(url: String, body: File, cancel: Cancel, gone: (Long) -> Unit): Said {
        val connection = open(URI.create(url).toURL())
        cancel.by { connection.disconnect() }
        try {
            connection.requestMethod = "PUT"
            connection.doOutput = true
            connection.useCaches = false
            connection.instanceFollowRedirects = false
            connection.connectTimeout = CONNECT_MS
            connection.readTimeout = ANSWER_MS
            connection.setRequestProperty("Content-Type", "application/gzip")
            // The system's own would name the phone's build.
            connection.setRequestProperty("User-Agent", "vibration-buttometer")
            // Sets Content-Length, and keeps the body from being held in memory to be sent again.
            connection.setFixedLengthStreamingMode(body.length())
            try {
                write(connection, body, cancel, gone)
            } catch (e: IOException) {
                // A server may refuse before it has all of it, and then what it said counts, not the send that broke off.
                if (cancel.asked) throw e
                return runCatching { answer(connection) }.getOrNull() ?: throw e
            }
            return answer(connection)
        } catch (e: RuntimeException) {
            // A connection closed under a call can fail in ways of its own.
            throw IOException("The connection broke.", e)
        } finally {
            cancel.by(null)
            connection.disconnect()
        }
    }

    private fun write(connection: HttpURLConnection, body: File, cancel: Cancel, gone: (Long) -> Unit) {
        body.inputStream().use { from ->
            connection.outputStream.use { out ->
                val piece = ByteArray(PIECE)
                var sent = 0L
                while (true) {
                    if (cancel.asked) throw IOException("The upload was stopped.")
                    val n = from.read(piece)
                    if (n < 0) break
                    out.write(piece, 0, n)
                    sent += n
                    gone(sent)
                }
            }
        }
    }

    private fun answer(connection: HttpURLConnection): Said {
        val status = connection.responseCode
        if (status < 0) throw IOException("The answer wasn't one.")
        return Said.from(status, connection.errorStream?.use(::start) ?: "", connection.getHeaderField("Retry-After"))
    }

    /** The start of a refusal's body, which is a line; anything longer isn't the server's. */
    private fun start(from: InputStream): String {
        val bytes = ByteArray(1024)
        var got = 0
        while (got < bytes.size) {
            val n = from.read(bytes, got, bytes.size - got)
            if (n < 0) break
            got += n
        }
        return String(bytes, 0, got, Charsets.UTF_8)
    }

    private companion object {
        const val PIECE = 1 shl 14
        const val CONNECT_MS = 15_000
        const val ANSWER_MS = 60_000
    }
}
