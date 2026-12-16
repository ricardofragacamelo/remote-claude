package com.remoteclaude.remote_claude.push

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Plan 17, S-142: the prompt is one, and whoever asks over it waits for the same answer. */
class PushPromptTest {
    private val prompt = PushPrompt()
    private val told = mutableListOf<PushStatus>()

    @Test
    fun `the first to ask shows it, and the second waits for the same answer`() {
        assertTrue(prompt.join { told.add(it) })
        assertFalse(prompt.join { told.add(it) })
        assertTrue(prompt.open)

        prompt.close { PushStatus.GRANTED }

        assertEquals(listOf(PushStatus.GRANTED, PushStatus.GRANTED), told)
    }

    @Test
    fun `the answer is read once the prompt is no longer open`() {
        prompt.join { told.add(it) }

        prompt.close { if (prompt.open) PushStatus.NOT_ASKED else PushStatus.DENIED }

        assertEquals(listOf(PushStatus.DENIED), told)
    }

    @Test
    fun `closing with nobody waiting tells nobody, and the next to ask shows it again`() {
        assertEquals(PushStatus.DENIED, prompt.close { PushStatus.DENIED })
        assertFalse(prompt.open)
        assertTrue(prompt.join { told.add(it) })
        assertTrue(told.isEmpty())
    }
}
