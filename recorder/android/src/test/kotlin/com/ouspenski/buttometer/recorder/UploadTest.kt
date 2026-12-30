package com.ouspenski.buttometer.recorder

import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.file.Files
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/** The call itself, against a server on this computer that takes one request and answers as it is told. */
class UploadTest {
    private val socket = ServerSocket(0, 1, InetAddress.getLoopbackAddress())
    private val address = "http://127.0.0.1:${socket.localPort}"
    private val body: File = Files.createTempFile("drive", ".gz").toFile().apply {
        deleteOnExit()
        writeBytes(ByteArray(100_000) { (it * 31).toByte() })
    }

    private class Request(val head: List<String>, val body: ByteArray) {
        fun header(name: String): String? = head.find { it.startsWith("$name:", ignoreCase = true) }?.substringAfter(":")?.trim()
    }

    /** Takes a request whole, then says [answer]. */
    private fun serve(answer: String): CompletableFuture<Request> {
        val got = CompletableFuture<Request>()
        thread(isDaemon = true) {
            try {
                socket.accept().use { s ->
                    val head = head(s)
                    val length = head.first { it.startsWith("Content-Length:", ignoreCase = true) }.substringAfter(":").trim().toInt()
                    val sent = ByteArray(length)
                    var at = 0
                    while (at < length) at += s.getInputStream().read(sent, at, length - at)
                    s.getOutputStream().write(answer.toByteArray())
                    s.getOutputStream().flush()
                    got.complete(Request(head, sent))
                }
            } catch (e: Exception) {
                got.completeExceptionally(e)
            }
        }
        return got
    }

    private fun head(s: Socket): List<String> {
        val out = ByteArrayOutputStream()
        while (!out.toString("UTF-8").endsWith("\r\n\r\n")) out.write(s.getInputStream().read())
        return out.toString("UTF-8").trim().split("\r\n")
    }

    @After
    fun close() = socket.close()

    @Test
    fun putsTheDriveWithItsLength() {
        val got = serve("HTTP/1.1 202 Accepted\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
        val gone = mutableListOf<Long>()
        assertEquals(Said.Taken, HttpUploads().put("$address/v1/drives/${"a0".repeat(16)}?keep=no", body, Cancel()) { gone.add(it) })
        val request = got.get(5, TimeUnit.SECONDS)
        assertEquals("PUT /v1/drives/${"a0".repeat(16)}?keep=no HTTP/1.1", request.head.first())
        assertEquals("100000", request.header("Content-Length"))
        assertEquals(null, request.header("Transfer-Encoding"))
        assertEquals("application/gzip", request.header("Content-Type"))
        assertEquals("vibration-buttometer", request.header("User-Agent"))
        assertArrayEquals(body.readBytes(), request.body)
        assertEquals(gone.sorted(), gone)
        assertEquals(100_000L, gone.last())
    }

    @Test
    fun readsWhyAndForHowLong() {
        serve("HTTP/1.1 429 Too Many Requests\r\nRetry-After: 120\r\nContent-Length: 17\r\nConnection: close\r\n\r\n{\"error\":\"later\"}")
        assertEquals(Said.Later(120), HttpUploads().put(address, body, Cancel()) {})
    }

    @Test
    fun noServerIsTheNetworksDoing() {
        socket.close()
        assertThrows(IOException::class.java) { HttpUploads().put(address, body, Cancel()) {} }
        // So is a connection that fails in a way of its own.
        val broken = HttpUploads { url ->
            object : HttpURLConnection(url) {
                override fun connect() = Unit
                override fun disconnect() = Unit
                override fun usingProxy() = false
                override fun getOutputStream(): OutputStream = throw IllegalStateException("closed")
                override fun getInputStream(): InputStream = throw IllegalStateException("closed")
            }
        }
        assertThrows(IOException::class.java) { broken.put(address, body, Cancel()) {} }
    }

    @Test
    fun stopsInTheMiddle() {
        // A server that takes the head and then nothing more, and never answers.
        val taken = CompletableFuture<Socket>()
        thread(isDaemon = true) { taken.complete(socket.accept().also(::head)) }
        val large = Files.createTempFile("drive", ".gz").toFile().apply {
            deleteOnExit()
            writeBytes(ByteArray(20_000_000))
        }
        val cancel = Cancel()
        val ended = CompletableFuture<Throwable?>()
        thread(isDaemon = true) { ended.complete(runCatching { HttpUploads().put(address, large, cancel) {} }.exceptionOrNull()) }
        taken.get(5, TimeUnit.SECONDS).use {
            cancel.ask()
            assertTrue(ended.get(5, TimeUnit.SECONDS) is IOException)
        }
        // Asked for before it begins, it never does.
        assertThrows(IOException::class.java) { HttpUploads().put(address, body, Cancel().apply { ask() }) {} }
    }

    @Test
    fun everyRefusalMeansWhatTheTableSays() {
        val table = listOf(
            Triple(400, "not-a-recording", Said.Refused),
            Triple(404, "not-here", Said.Later(null)),
            Triple(405, "no-such-call", Said.Refused),
            Triple(410, "app-too-old", Said.TooOld),
            Triple(411, "no-length", Said.Refused),
            Triple(413, "too-large", Said.Refused),
            Triple(429, "later", Said.Later(null)),
            Triple(500, "ours", Said.Later(null)),
        )
        for ((status, error, means) in table) {
            assertEquals("$status", means, Said.from(status, "{\"error\":\"$error\"}", null))
            assertEquals("$status with no body", means, Said.from(status, "", null))
        }
        // What the body says goes before the status, unless this app doesn't know it.
        assertEquals(Said.Refused, Said.from(500, "{\"error\": \"too-large\"}", null))
        assertEquals(Said.TooOld, Said.from(410, "{\"error\":\"something-newer\"}", null))
        // Something in between that isn't the server.
        assertEquals(Said.Later(null), Said.from(502, "<html>Bad gateway</html>", null))
        assertEquals(Said.Later(null), Said.from(302, "", null))
        assertEquals(Said.Later(null), Said.from(200, "", null))
        assertEquals(Said.Later(90), Said.from(500, "", " 90 "))
        assertEquals(Said.Later(null), Said.from(429, "", "Wed, 21 Oct 2026 07:28:00 GMT"))
    }
}
