package com.ouspenski.buttometer.recorder

/** The rate samples arrived at, from their own timestamps in nanoseconds. */
object Rate {
    /** Seconds from the first sample to the last; 0 for fewer than two. */
    fun spanSeconds(timestampsNs: List<Long>): Double =
        if (timestampsNs.size < 2) 0.0 else (timestampsNs.last() - timestampsNs.first()) / 1e9

    /** Intervals over the span, in samples per second; 0 for fewer than two or no span. */
    fun hz(timestampsNs: List<Long>): Double {
        val span = spanSeconds(timestampsNs)
        return if (span > 0) (timestampsNs.size - 1) / span else 0.0
    }
}
