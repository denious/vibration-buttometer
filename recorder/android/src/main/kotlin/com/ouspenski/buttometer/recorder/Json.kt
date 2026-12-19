package com.ouspenski.buttometer.recorder

import java.util.Locale

/** Just enough JSON to write the recording's notes: maps, lists, strings, numbers, booleans and null. */
object Json {
    fun write(value: Any?): String = StringBuilder().also { append(it, value) }.toString()

    private fun append(sb: StringBuilder, value: Any?) {
        when (value) {
            null -> sb.append("null")
            is String -> string(sb, value)
            is Boolean -> sb.append(value)
            is Int, is Long -> sb.append(value)
            is Float -> number(sb, value.toDouble())
            is Double -> number(sb, value)
            is Map<*, *> -> {
                sb.append('{')
                value.entries.forEachIndexed { i, (k, v) ->
                    if (i > 0) sb.append(',')
                    string(sb, k.toString())
                    sb.append(':')
                    append(sb, v)
                }
                sb.append('}')
            }
            is Iterable<*> -> {
                sb.append('[')
                value.forEachIndexed { i, v ->
                    if (i > 0) sb.append(',')
                    append(sb, v)
                }
                sb.append(']')
            }
            else -> string(sb, value.toString())
        }
    }

    /** A whole number without a decimal point; anything else rounded to six decimals, trailing zeros dropped. */
    private fun number(sb: StringBuilder, d: Double) {
        if (d.isNaN() || d.isInfinite()) {
            sb.append("null")
            return
        }
        if (d == Math.rint(d) && Math.abs(d) < 1e15) {
            sb.append(d.toLong())
            return
        }
        sb.append(String.format(Locale.ROOT, "%.6f", d).trimEnd('0').trimEnd('.'))
    }

    private fun string(sb: StringBuilder, s: String) {
        sb.append('"')
        for (c in s) {
            when {
                c == '"' -> sb.append("\\\"")
                c == '\\' -> sb.append("\\\\")
                c == '\n' -> sb.append("\\n")
                c == '\r' -> sb.append("\\r")
                c == '\t' -> sb.append("\\t")
                c < ' ' -> sb.append(String.format(Locale.ROOT, "\\u%04x", c.code))
                else -> sb.append(c)
            }
        }
        sb.append('"')
    }
}
