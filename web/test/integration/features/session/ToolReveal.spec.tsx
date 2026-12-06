import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';

import { ConversationReader, requestToolReveal } from '@/features/session';
import { useToolRevealStore } from '@/features/session/store/tool-reveal.store';
import { api } from '@/shared/api/api';
import { aToolCall } from '../../../support/canonical-tool';
import { aHistoryPage, conversationRef, OURS, said } from '../../../support/history';
import { aLiveSocket } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';
import { render, translator } from '../../../support/render';

const t = translator('en');

const started = (toolUseId: string, command: string) => ({
  type: 'tool.started',
  payload: { toolUseId, ...aToolCall('Bash', { command }) },
});

function mount() {
  render(
    <ConversationReader
      conversation={conversationRef(OURS)}
      onResumed={vi.fn()}
      onClose={vi.fn()}
    />,
  );
}

/** "Open in the conversation", from the trail — plan 14, B-27. */
describe('showing a tool call in its conversation', () => {
  let socket: LiveSocket;

  beforeEach(() => {
    socket = aLiveSocket();
    useToolRevealStore.setState({ pending: null, missing: null });
  });

  afterEach(() => {
    socket.close();
    vi.restoreAllMocks();
  });

  it('reads back until the call is on screen, and marks it — S-119', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValueOnce(aHistoryPage([said('m3', 'the latest')], { nextCursor: 'm3' }))
      .mockResolvedValueOnce(aHistoryPage([said('m1', 'early'), started('t1', 'pnpm test')]));
    act(() => requestToolReveal(conversationRef(OURS), 't1'));

    mount();

    await waitFor(() =>
      expect(document.querySelector('[data-tool-use-id="t1"]')).toHaveAttribute(
        'data-revealed',
        'true',
      ),
    );
    expect(get).toHaveBeenCalledTimes(2);
    expect(useToolRevealStore.getState().pending).toBeNull();
  });

  it('a call the conversation does not have, read to its first message, is said — S-121', async () => {
    vi.spyOn(api, 'get').mockResolvedValue(aHistoryPage([said('m1', 'only this')]));
    act(() => requestToolReveal(conversationRef(OURS), 'gone'));

    mount();

    expect(await screen.findByText(t('transcript.error.toolUseUnknown'))).toBeVisible();
  });

  it('a call asked for in another conversation is left alone', async () => {
    vi.spyOn(api, 'get').mockResolvedValue(aHistoryPage([said('m1', 'only this')]));
    act(() => requestToolReveal(conversationRef('another'), 't1'));

    mount();

    expect(await screen.findByText('only this')).toBeVisible();
    expect(useToolRevealStore.getState().pending).not.toBeNull();
    expect(screen.queryByText(t('transcript.error.toolUseUnknown'))).toBeNull();
  });
});
