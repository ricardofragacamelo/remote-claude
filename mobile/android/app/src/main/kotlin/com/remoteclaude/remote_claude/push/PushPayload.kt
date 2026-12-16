package com.remoteclaude.remote_claude.push

/**
 * What crosses the push channel, with no Android in it — so it is tested on the JVM alone.
 *
 * The keys are the three the backend's payload is allowed to carry, plus its `kind`. Everything
 * else the supplier adds to a message (its own bookkeeping keys) is dropped here rather than
 * handed to Dart: the Dart side reads defensively, but it should not have to (S-19, S-20).
 *
 * Two messages are not about a request: [DEVICE_APPROVED] (plan 17, F3) and [TEST] (plan 17, B-15),
 * which carry the device and nothing else. A notice of a run of a workflow, [WORKFLOW_RUN] (plan 32,
 * B-43), carries the run and the notice, and nothing of what the run did. What a payload must carry
 * depends on its kind.
 */
object PushPayload {
    const val KIND = "kind"
    const val SESSION_ID = "sessionId"
    const val REQUEST_ID = "requestId"
    const val EXPIRES_AT = "expiresAt"
    const val DEVICE_ID = "deviceId"
    const val DECISION_ID = "decisionId"
    const val RUN_ID = "runId"
    const val NOTICE = "notice"

    /** What the payload calls a withdrawal — `withdrawalKind` on the Dart side. */
    const val WITHDRAWAL = "permissionResolved"

    /** What the payload calls the phone's own approval — `deviceApprovedKind` on the Dart side. */
    const val DEVICE_APPROVED = "deviceApproved"

    /** What the payload calls the devices screen's test notification — `testPushKind` on the Dart side. */
    const val TEST = "test"

    /** What the payload calls a decision of the box (plan 31) — `decisionKind` on the Dart side. */
    const val DECISION = "decision"

    /** The silent withdrawal of a decision that closed (plan 31, D-13). */
    const val DECISION_RESOLVED = "decisionResolved"

    /**
     * What the payload calls a notice of a run of a workflow (plan 32, B-24) — `workflowRunKind` on
     * the Dart side.
     */
    const val WORKFLOW_RUN = "workflowRun"

    /** The event kinds the Dart side filters on — `PushEventKind`. */
    const val EVENT_TOKEN = "token"
    const val EVENT_ARRIVAL = "arrival"
    const val EVENT_OPENING = "opening"

    private val KEYS = listOf(KIND, SESSION_ID, REQUEST_ID, EXPIRES_AT)
    private val REQUIRED = listOf(SESSION_ID, REQUEST_ID, EXPIRES_AT)
    private val DEVICE_KEYS = listOf(KIND, DEVICE_ID)

    /** The kinds about the phone itself, rather than about a request. */
    private val DEVICE_KINDS = setOf(DEVICE_APPROVED, TEST)

    /** The kinds about a decision of the box: the decision and nothing else crosses. */
    private val DECISION_KINDS = setOf(DECISION, DECISION_RESOLVED)
    private val DECISION_KEYS = listOf(KIND, DECISION_ID)

    /**
     * What crosses of a run's notice: the run the tap opens, and the notice the tag names (absent
     * when the backend did not send it). Never the workflow's name, the steps nor the owner's message:
     * they were the notification's words, and the screen reads the run from the server.
     */
    private val WORKFLOW_KEYS = listOf(KIND, RUN_ID, NOTICE)

    /** How much of a token may reach a log line: the last six characters, never the whole. */
    private const val TOKEN_TAIL = 6

    /**
     * The payload out of whatever the platform handed over, or `null` when it is not one of ours.
     *
     * An intent that started the app from the launcher carries no payload, and must not be read
     * as a tap on a notification.
     */
    fun of(source: Map<String, String?>): Map<String, String>? {
        val (keys, required) = when (source[KIND]) {
            in DEVICE_KINDS -> DEVICE_KEYS to listOf(DEVICE_ID)
            in DECISION_KINDS -> DECISION_KEYS to listOf(DECISION_ID)
            WORKFLOW_RUN -> WORKFLOW_KEYS to listOf(RUN_ID)
            else -> KEYS to REQUIRED
        }

        if (required.any { source[it].isNullOrBlank() }) {
            return null
        }

        return keys.mapNotNull { key -> source[key]?.let { key to it } }.toMap()
    }

    /**
     * Whether this message is about the phone itself — its approval or a test — and so goes on the
     * device channel, apart from the requests.
     */
    fun isAboutDevice(payload: Map<String, String>): Boolean = payload[KIND] in DEVICE_KINDS

    /**
     * Whether this message goes on the device channel: the phone's own, and a run's notice — the
     * channel the backend names for it when the library shows it on its own.
     */
    fun onDeviceChannel(payload: Map<String, String>): Boolean =
        isAboutDevice(payload) || payload[KIND] == WORKFLOW_RUN

    /** Whether this message exists to take a notification down rather than show one. */
    fun isWithdrawal(payload: Map<String, String>): Boolean =
        payload[KIND] == WITHDRAWAL || payload[KIND] == DECISION_RESOLVED

    /**
     * The notification tag: the request, so a second delivery replaces the first (D-15) — or, for
     * the approval and the test, the device, the same tags the backend gives them. The test's own
     * tag is what keeps a withdrawal from taking it down, and it from replacing a request.
     */
    fun tagOf(payload: Map<String, String>): String = when (payload[KIND]) {
        DEVICE_APPROVED -> "device:${payload.getValue(DEVICE_ID)}"
        TEST -> "test:${payload.getValue(DEVICE_ID)}"
        DECISION, DECISION_RESOLVED -> "decision:${payload.getValue(DECISION_ID)}"
        // One per run and notice, the backend's `workflow:<runId>:<notice>`.
        WORKFLOW_RUN -> "workflow:${payload.getValue(RUN_ID)}:${payload[NOTICE].orEmpty()}"
        else -> payload.getValue(REQUEST_ID)
    }

    /** One event on the stream, in the shape `PlatformPushGateway` reads. */
    fun event(kind: String, data: Map<String, String>): Map<String, Any> =
        mapOf("kind" to kind, "data" to data)

    /** A token as a log line may show it. */
    fun tail(token: String?): String =
        if (token.isNullOrEmpty()) "none" else token.takeLast(TOKEN_TAIL)
}

/**
 * Where this installation stands with notifications, in the words `permissionFrom` reads.
 *
 * [UNAVAILABLE] is not [DENIED]: it is a build with no transport configured, which the user
 * cannot change from the system settings (D-21).
 */
enum class PushStatus(val wire: String) {
    NOT_ASKED("notAsked"),
    GRANTED("granted"),
    DENIED("denied"),
    UNAVAILABLE("unavailable");

    companion object {
        /**
         * @param transport whether a push transport is configured in this build at all
         * @param runtimePermission whether this Android version asks for the permission at runtime
         * @param granted whether the runtime permission is held (always true where there is none)
         * @param enabled whether the system settings let this app post notifications
         * @param asked whether this app has ever shown the permission prompt
         * @param prompting whether the prompt is on screen now: shown, and not answered yet
         */
        fun resolve(
            transport: Boolean,
            runtimePermission: Boolean,
            granted: Boolean,
            enabled: Boolean,
            asked: Boolean,
            prompting: Boolean,
        ): PushStatus = when {
            !transport -> UNAVAILABLE
            granted && enabled -> GRANTED
            runtimePermission && !granted && (!asked || prompting) -> NOT_ASKED
            else -> DENIED
        }
    }
}
