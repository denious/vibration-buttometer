package com.ouspenski.buttometer.recorder

/**
 * A failure in two parts: the sentence the check screen shows, never a raw exception, and the real error
 * with its stack trace, which goes into the recording's `error` note for the diagnostics.
 */
object Fault {
    const val OUT_OF_SPACE = "The device ran out of space, so the recording stopped there. What it recorded until then is kept."
    const val UNKNOWN = "Something went wrong, so the recording stopped there. What it recorded until then is kept. " +
        "If it happens again, please report it."
    const val OPEN_FAILED = "The recording couldn't be started. Tap Start to try again, and if it happens again, please report it."

    /** The most of a stack trace kept in a note: enough for the frames that matter. */
    private const val TRACE_CHARS = 4000

    /** A full phone fails a write with ENOSPC, in the exception or one it wraps. */
    fun isOutOfSpace(e: Throwable): Boolean =
        generateSequence(e) { it.cause }.any { it.message?.contains("ENOSPC") == true }

    /** Whether a recording's `error` note, as its line of JSON, is a full device's: it names ENOSPC. */
    fun notesOutOfSpace(errorNote: String): Boolean = errorNote.contains("ENOSPC")

    /** The sentence the check screen shows as it is. */
    fun describe(e: Throwable): String = if (isOutOfSpace(e)) OUT_OF_SPACE else UNKNOWN

    /** The stack trace, causes included, cut to [TRACE_CHARS]. */
    fun trace(e: Throwable): String = e.stackTraceToString().take(TRACE_CHARS)
}
