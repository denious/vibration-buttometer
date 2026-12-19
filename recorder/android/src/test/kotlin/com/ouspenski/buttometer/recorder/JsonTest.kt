package com.ouspenski.buttometer.recorder

import org.junit.Assert.assertEquals
import org.junit.Test

class JsonTest {
    @Test
    fun writesNestedValues() {
        val v = linkedMapOf(
            "a" to 1,
            "b" to 4.1,
            "c" to listOf(true, null, "x"),
            "d" to linkedMapOf("e" to 2.0),
        )
        assertEquals("""{"a":1,"b":4.1,"c":[true,null,"x"],"d":{"e":2}}""", Json.write(v))
    }

    @Test
    fun escapesStrings() {
        assertEquals("\"q\\\"b\\\\n\\nt\\u0001\"", Json.write("q\"b\\n\nt\u0001"))
    }

    @Test
    fun roundsToSixDecimalsAndWritesNoNaN() {
        assertEquals("0.333333", Json.write(1.0 / 3))
        assertEquals("null", Json.write(Double.NaN))
        assertEquals("-0.5", Json.write(-0.5f))
    }
}
