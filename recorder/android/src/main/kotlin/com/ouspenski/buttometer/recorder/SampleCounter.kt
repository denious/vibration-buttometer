package com.ouspenski.buttometer.recorder

/**
 * Counts samples as they arrive, and the gaps between them: an interval more than five times the
 * sensor's shortest delay (docs/recording-format.md). Counting only.
 */
class SampleCounter(minDelayUs: Int) {
    private val typicalNs = (if (minDelayUs > 0) minDelayUs else DEFAULT_DELAY_US) * 1000L
    private var firstNs = 0L
    private var lastNs = 0L

    var samples = 0L
        private set
    var gaps = 0
        private set
    var gapNs = 0L
        private set

    /** Samples in the last second, for the check screen's live rate. */
    private val recent = LongArray(RECENT)
    private var recentCount = 0
    private var recentNext = 0

    fun add(timestampNs: Long) {
        if (samples == 0L) {
            firstNs = timestampNs
        } else {
            val interval = timestampNs - lastNs
            if (interval > GAP_FACTOR * typicalNs) {
                gaps++
                gapNs += interval - typicalNs
            }
        }
        lastNs = timestampNs
        samples++
        recent[recentNext] = timestampNs
        recentNext = (recentNext + 1) % RECENT
        if (recentCount < RECENT) recentCount++
    }

    val seconds: Double get() = if (samples < 2) 0.0 else (lastNs - firstNs) / 1e9

    /** Over the whole recording: intervals over the span. */
    val rateHz: Double get() = if (seconds > 0) (samples - 1) / seconds else 0.0

    /** Over the last [RECENT] samples, so the check screen shows a drop as it happens. */
    val recentRateHz: Double
        get() {
            if (recentCount < 2) return 0.0
            val newest = recent[(recentNext - 1 + RECENT) % RECENT]
            val oldest = recent[(recentNext - recentCount + RECENT) % RECENT]
            val span = (newest - oldest) / 1e9
            return if (span > 0) (recentCount - 1) / span else 0.0
        }

    companion object {
        const val GAP_FACTOR = 5
        const val DEFAULT_DELAY_US = 2500
        const val RECENT = 400
    }
}
