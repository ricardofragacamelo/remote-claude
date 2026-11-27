package com.remoteclaude.remote_claude.device

import org.junit.Assert.assertEquals
import org.junit.Test

// Plan 17, B-15 · S-72: what the phone reports about itself on every registration.
class DeviceDescriptionTest {
    @Test
    fun `names the model and the system with its version`() {
        assertEquals(
            mapOf("model" to "Pixel 8", "osVersion" to "Android 15"),
            DeviceDescription.of("Pixel 8", "15"),
        )
    }

    @Test
    fun `leaves out what the system left blank, rather than sending it empty`() {
        assertEquals(emptyMap<String, String>(), DeviceDescription.of(null, null))
        assertEquals(emptyMap<String, String>(), DeviceDescription.of("  ", ""))
        assertEquals(mapOf("osVersion" to "Android 14"), DeviceDescription.of(null, " 14 "))
    }

    @Test
    fun `cuts a value to the contract's limit, so it never costs the registration`() {
        val described = DeviceDescription.of("x".repeat(150), "9".repeat(80))

        assertEquals(DeviceDescription.MODEL_LIMIT, described.getValue("model").length)
        assertEquals(DeviceDescription.OS_VERSION_LIMIT, described.getValue("osVersion").length)
    }

    @Test
    fun `a value exactly at the limit is kept whole`() {
        val model = "m".repeat(DeviceDescription.MODEL_LIMIT)

        assertEquals(model, DeviceDescription.of(model, null).getValue("model"))
    }
}
