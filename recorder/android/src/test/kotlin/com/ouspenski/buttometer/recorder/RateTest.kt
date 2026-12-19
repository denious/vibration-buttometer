package com.ouspenski.buttometer.recorder

import org.junit.Assert.assertEquals
import org.junit.Test

class RateTest {
    @Test
    fun evenSamplesAt400HzRead400() {
        val stepNs = 2_500_000L
        val timestamps = List(401) { it * stepNs }
        assertEquals(1.0, Rate.spanSeconds(timestamps), 1e-12)
        assertEquals(400.0, Rate.hz(timestamps), 1e-9)
    }

    @Test
    fun fewerThanTwoSamplesReadZero() {
        assertEquals(0.0, Rate.hz(emptyList()), 0.0)
        assertEquals(0.0, Rate.hz(listOf(123L)), 0.0)
    }

    @Test
    fun samplesWithNoSpanReadZero() {
        assertEquals(0.0, Rate.hz(listOf(5L, 5L)), 0.0)
    }
}
