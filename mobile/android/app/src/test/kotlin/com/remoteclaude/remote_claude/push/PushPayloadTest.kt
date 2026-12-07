package com.remoteclaude.remote_claude.push

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PushPayloadTest {
    private val complete = mapOf(
        "kind" to "permissionRequested",
        "sessionId" to "s-1",
        "requestId" to "r-1",
        "expiresAt" to "2026-09-23T12:00:00Z",
    )

    @Test
    fun `keeps the four keys of a permission payload`() {
        assertEquals(complete, PushPayload.of(complete))
    }

    @Test
    fun `drops every key the supplier adds`() {
        val source = complete + mapOf("google.message_id" to "0:1", "from" to "123", "collapse_key" to "x")

        assertEquals(complete, PushPayload.of(source))
    }

    @Test
    fun `is not a payload when any required key is missing, null or blank`() {
        for (key in listOf("sessionId", "requestId", "expiresAt")) {
            assertNull(key, PushPayload.of(complete - key))
            assertNull(key, PushPayload.of(complete + (key to null)))
            assertNull(key, PushPayload.of(complete + (key to " ")))
        }
    }

    @Test
    fun `a launcher intent carries no payload`() {
        assertNull(PushPayload.of(emptyMap()))
    }

    @Test
    fun `kind is optional, and without it the message is not a withdrawal`() {
        val payload = PushPayload.of(complete - "kind")!!

        assertFalse(payload.containsKey("kind"))
        assertFalse(PushPayload.isWithdrawal(payload))
    }

    @Test
    fun `a withdrawal is the kind the backend sends when the permission resolves`() {
        assertTrue(PushPayload.isWithdrawal(complete + ("kind" to "permissionResolved")))
        assertFalse(PushPayload.isWithdrawal(complete))
    }

    @Test
    fun `a decision carries its id and nothing else, tagged by it, its close a silent withdrawal`() {
        val decision = mapOf("kind" to "decision", "decisionId" to "d-1", "sessionId" to "s-1")
        val resolved = mapOf("kind" to "decisionResolved", "decisionId" to "d-1")

        assertEquals(mapOf("kind" to "decision", "decisionId" to "d-1"), PushPayload.of(decision))
        assertEquals("decision:d-1", PushPayload.tagOf(PushPayload.of(decision)!!))
        assertFalse(PushPayload.isWithdrawal(PushPayload.of(decision)!!))
        assertTrue(PushPayload.isWithdrawal(PushPayload.of(resolved)!!))
        assertEquals("decision:d-1", PushPayload.tagOf(PushPayload.of(resolved)!!))
        assertNull(PushPayload.of(mapOf("kind" to "decision", "decisionId" to " ")))
    }

    @Test
    fun `a run's notice carries the run and the notice, tagged by both, on the device channel`() {
        val notice = mapOf(
            "kind" to "workflowRun",
            "runId" to "run-1",
            "notice" to "runFailed",
            "deviceId" to "dev-1",
            "workflow" to "nightly",
            "steps" to "3",
            "message" to "the owner's words",
        )
        val payload = PushPayload.of(notice)!!

        assertEquals(mapOf("kind" to "workflowRun", "runId" to "run-1", "notice" to "runFailed"), payload)
        assertEquals("workflow:run-1:runFailed", PushPayload.tagOf(payload))
        assertFalse(PushPayload.isWithdrawal(payload))
        assertFalse(PushPayload.isAboutDevice(payload))
        assertTrue(PushPayload.onDeviceChannel(payload))
    }

    @Test
    fun `a run's notice needs its run, and without the notice its tag still names the run`() {
        val bare = PushPayload.of(mapOf("kind" to "workflowRun", "runId" to "run-1", "deviceId" to "dev-1"))!!

        assertEquals(mapOf("kind" to "workflowRun", "runId" to "run-1"), bare)
        assertEquals("workflow:run-1:", PushPayload.tagOf(bare))
        assertNull(PushPayload.of(mapOf("kind" to "workflowRun", "runId" to " ")))
        assertNull(PushPayload.of(mapOf("kind" to "workflowRun", "notice" to "runFinished")))
    }

    @Test
    fun `only the phone's own messages and a run's notice go on the device channel`() {
        assertTrue(PushPayload.onDeviceChannel(mapOf("kind" to "deviceApproved", "deviceId" to "d")))
        assertTrue(PushPayload.onDeviceChannel(mapOf("kind" to "test", "deviceId" to "d")))
        assertFalse(PushPayload.onDeviceChannel(complete))
    }

    @Test
    fun `the tag is the request`() {
        assertEquals("r-1", PushPayload.tagOf(complete))
    }

    @Test
    fun `an event has the shape the Dart gateway reads`() {
        assertEquals(
            mapOf("kind" to "opening", "data" to complete),
            PushPayload.event(PushPayload.EVENT_OPENING, complete),
        )
    }

    @Test
    fun `a token reaches a log line as its last six characters only`() {
        assertEquals("456789", PushPayload.tail("abc0123456789"))
        assertEquals("abc", PushPayload.tail("abc"))
        assertEquals("none", PushPayload.tail(""))
        assertEquals("none", PushPayload.tail(null))
    }

    // Plan 17, F3 · S-126: the approval carries the device, and nothing a request carries.
    private val approval = mapOf("kind" to "deviceApproved", "deviceId" to "dev_1")

    @Test
    fun `keeps the kind and the device of an approval, and nothing else`() {
        assertEquals(approval, PushPayload.of(approval + mapOf("requestId" to "r-1", "from" to "123")))
        assertTrue(PushPayload.isAboutDevice(approval))
        assertFalse(PushPayload.isWithdrawal(approval))
    }

    @Test
    fun `an approval without its device is not a payload`() {
        assertNull(PushPayload.of(mapOf("kind" to "deviceApproved")))
        assertNull(PushPayload.of(approval + ("deviceId" to " ")))
    }

    @Test
    fun `a request still needs its three keys, even next to a device`() {
        assertNull(PushPayload.of(mapOf("kind" to "permissionRequested", "deviceId" to "dev_1")))
        assertFalse(PushPayload.isAboutDevice(complete))
    }

    @Test
    fun `an approval is tagged by its device, as the backend tags it`() {
        assertEquals("device:dev_1", PushPayload.tagOf(approval))
        assertEquals("r-1", PushPayload.tagOf(complete))
    }

    // Plan 17, B-15 · S-74: the test carries the device, and nothing a request carries.
    private val test = mapOf("kind" to "test", "deviceId" to "dev_1")

    @Test
    fun `keeps the kind and the device of a test, and nothing else`() {
        assertEquals(test, PushPayload.of(test + mapOf("sessionId" to "s-1", "google.message_id" to "0:1")))
        assertTrue(PushPayload.isAboutDevice(test))
        assertFalse(PushPayload.isWithdrawal(test))
    }

    @Test
    fun `a test without its device is not a payload`() {
        assertNull(PushPayload.of(mapOf("kind" to "test")))
        assertNull(PushPayload.of(test + ("deviceId" to " ")))
        assertNull(PushPayload.of(test + ("deviceId" to null)))
    }

    @Test
    fun `a test has its own tag, apart from the approval and from every request`() {
        assertEquals("test:dev_1", PushPayload.tagOf(test))
        assertEquals("device:dev_1", PushPayload.tagOf(mapOf("kind" to "deviceApproved", "deviceId" to "dev_1")))
    }

    // R-06 · what an app from before B-15 did with a test: in the foreground it read it as a request,
    // found no session, request or deadline, and dropped it — nothing shown, nothing for Dart. That is
    // the payload this rule still drops for any kind it does not know, which is why the backend
    // refuses the test below the minimum version (appTooOld) instead of sending it.
    @Test
    fun `a kind this build does not know is still read as a request, and dropped without its keys`() {
        assertNull(PushPayload.of(mapOf("kind" to "somethingNew", "deviceId" to "dev_1")))
    }
}
