package com.remoteclaude.remote_claude.share

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ShareRequestTest {
    @Test
    fun `reads a text and its subject`() {
        assertEquals(
            ShareRequest.Text("# Report", "Diagnostic report"),
            ShareRequest.of("text", mapOf("text" to "# Report", "subject" to "Diagnostic report")),
        )
    }

    @Test
    fun `reads a file of the share folder with its name and type`() {
        assertEquals(
            ShareRequest.File("/data/cache/share/log.jsonl", "log.jsonl", "application/x-ndjson"),
            ShareRequest.of(
                "file",
                mapOf("path" to "/data/cache/share/log.jsonl", "name" to "log.jsonl", "type" to "application/x-ndjson"),
            ),
        )
    }

    @Test
    fun `a missing text, path or name is no request, and nor is an unknown method`() {
        assertNull(ShareRequest.of("text", mapOf("subject" to "s")))
        assertNull(ShareRequest.of("file", mapOf("name" to "a")))
        assertNull(ShareRequest.of("file", mapOf("path" to "/c/share/a")))
        assertNull(ShareRequest.of("print", mapOf("text" to "t")))
        assertNull(ShareRequest.of("text", null))
    }

    @Test
    fun `a type that is no type is shared as any type`() {
        val request = ShareRequest.of("file", mapOf("path" to "/c/share/a", "name" to "a", "type" to "weird"))

        assertEquals(ShareRequest.ANY_TYPE, (request as ShareRequest.File).type)
    }

    @Test
    fun `only a file of the share folder is ever shared`() {
        assertTrue(ShareRequest.inFolder("/data/cache/share/report.json"))
        assertFalse(ShareRequest.inFolder("/data/cache/other/report.json"))
        assertFalse(ShareRequest.inFolder("/data/cache/share/../secrets"))
        assertNull(ShareRequest.of("file", mapOf("path" to "/data/files/creds", "name" to "creds")))
    }
}
