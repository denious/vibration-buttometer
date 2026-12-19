package com.ouspenski.buttometer.recorder

import org.junit.Assert.assertEquals
import org.junit.Test

class SampleCounterTest {
    @Test
    fun countsSamplesAndTheRate() {
        val c = SampleCounter(2500)
        for (i in 0..400) c.add(i * 2_500_000L)
        assertEquals(401L, c.samples)
        assertEquals(1.0, c.seconds, 1e-12)
        assertEquals(400.0, c.rateHz, 1e-9)
        assertEquals(400.0, c.recentRateHz, 1e-9)
        assertEquals(0, c.gaps)
    }

    @Test
    fun aGapIsMoreThanFiveTimesTheShortestDelay() {
        val c = SampleCounter(2500)
        c.add(0)
        c.add(12_500_000) // exactly five times: not a gap
        c.add(25_000_001) // just over: a gap
        assertEquals(1, c.gaps)
        assertEquals(25_000_001L - 12_500_000L - 2_500_000L, c.gapNs)
    }

    @Test
    fun withoutAShortestDelayItAssumes400Hz() {
        val c = SampleCounter(0)
        c.add(0)
        c.add(13_000_000)
        assertEquals(1, c.gaps)
    }

    @Test
    fun theRecentRateFollowsADrop() {
        val c = SampleCounter(2500)
        var t = 0L
        repeat(1000) { t += 2_500_000L; c.add(t) }
        repeat(SampleCounter.RECENT) { t += 5_000_000L; c.add(t) }
        assertEquals(200.0, c.recentRateHz, 1e-9)
    }
}
