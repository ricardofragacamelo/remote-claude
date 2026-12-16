package com.remoteclaude.remote_claude.push

/**
 * The permission prompt while it is on screen, and everybody waiting for what the person says.
 *
 * Android shows one prompt at a time and cancels a second request made over it — a cancellation
 * that would read as a refusal. So whoever asks while it is [open] waits for the same answer.
 */
class PushPrompt {
    private val waiting = mutableListOf<(PushStatus) -> Unit>()

    /** Whether the prompt was shown and nobody has answered it yet. */
    val open: Boolean
        get() = waiting.isNotEmpty()

    /** Waits for the answer. Returns whether the prompt has to be shown: it was not open before. */
    fun join(answer: (PushStatus) -> Unit): Boolean {
        val first = !open
        waiting.add(answer)
        return first
    }

    /**
     * The prompt closed: everybody waiting is told what [status] says from now on — read once the
     * prompt is no longer open, since the status depends on it.
     */
    fun close(status: () -> PushStatus): PushStatus {
        val told = waiting.toList()
        waiting.clear()

        return status().also { answer -> told.forEach { it(answer) } }
    }
}
