package com.ouspenski.buttometer.recorder

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class FaultTest {
    @Test
    fun aFullPhoneIsNamedPlainly() {
        // As Android's FileOutputStream reports it, with the errno wrapped inside.
        val e = IOException("write failed: ENOSPC (No space left on device)", RuntimeException("ENOSPC"))
        assertTrue(Fault.isOutOfSpace(e))
        assertEquals(Fault.OUT_OF_SPACE, Fault.describe(e))
    }

    @Test
    fun aFullPhoneIsFoundInsideAWrapper() {
        val e = IllegalStateException("couldn't flush", IOException("write failed: ENOSPC (No space left on device)"))
        assertTrue(Fault.isOutOfSpace(e))
    }

    @Test
    fun anyOtherFaultGetsTheFriendlySentenceNeverTheException() {
        val e = IOException("write failed: EIO (I/O error)")
        assertFalse(Fault.isOutOfSpace(e))
        assertEquals(Fault.UNKNOWN, Fault.describe(e))
    }

    @Test
    fun aFullDeviceIsReadBackFromTheErrorNote() {
        val full = IOException("write failed: ENOSPC (No space left on device)")
        val note = "{\"at\":12.5,\"where\":\"write\",\"what\":\"java.io.IOException\",\"message\":\"${full.message}\",\"trace\":\"\"}"
        assertTrue(Fault.notesOutOfSpace(note))
        assertFalse(Fault.notesOutOfSpace(note.replace("ENOSPC", "EIO")))
    }

    @Test
    fun theTraceKeepsTheRealErrorAndItsCause() {
        val e = IllegalStateException("couldn't flush", IOException("write failed: EIO (I/O error)"))
        val trace = Fault.trace(e)
        assertTrue(trace.startsWith("java.lang.IllegalStateException: couldn't flush"))
        assertTrue(trace.contains("Caused by: java.io.IOException: write failed: EIO (I/O error)"))
        assertTrue(trace.length <= 4000)
    }
}
