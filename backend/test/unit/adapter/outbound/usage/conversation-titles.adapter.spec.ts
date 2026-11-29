import { describe, expect, it, vi } from 'vitest';

import {
  ConversationTitlesAdapter,
  TITLE_CACHE_SIZE,
  TITLE_TTL_MS,
} from '@adapter/outbound/usage/conversation-titles.adapter';
import type { TranscriptStore } from '@application/transcript';
import type { ConversationRef } from '@domain/engine';
import type { TranscriptSession } from '@domain/transcript';
import { aTranscriptSession } from '../../../../support/builders/transcript.builder';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

/** What the breakdown asks about one conversation. */
function aRow(conversationId = 'conv-1', engine = 'claude') {
  return { userId: 'auth|alice', engine, conversationId, folder: '/srv/app' };
}

/** A store whose `find` answers [answer] for every conversation, counting the questions. */
function aStore(answer: (ref: ConversationRef) => Promise<TranscriptSession | null>) {
  const find = vi.fn(answer);
  return { find, store: { find } as unknown as TranscriptStore };
}

function titled(summary: string): () => Promise<TranscriptSession | null> {
  return () => Promise.resolve(aTranscriptSession({ summary }));
}

function anAdapter(store: TranscriptStore) {
  const clock = new FixedClock(new Date('2026-11-29T12:00:00.000Z'));
  const log = new RecordingLogger();
  return { adapter: new ConversationTitlesAdapter(store, clock, log.logger), clock, log };
}

describe('ConversationTitlesAdapter — plan 16, B-09', () => {
  it('names a conversation by the summary the history keeps — S-43', async () => {
    const { find, store } = aStore(titled('Fix the build'));
    const { adapter } = anAdapter(store);

    await expect(adapter.titleOf(aRow())).resolves.toBe('Fix the build');
    expect(find.mock.calls[0]?.[0].key).toBe('claude:conv-1');
  });

  it('answers null for an empty summary', async () => {
    const { store } = aStore(titled('   '));

    await expect(anAdapter(store).adapter.titleOf(aRow())).resolves.toBeNull();
  });

  it('answers null for a conversation that is gone — S-43', async () => {
    const { store } = aStore(() => Promise.resolve(null));

    await expect(anAdapter(store).adapter.titleOf(aRow())).resolves.toBeNull();
  });

  it.each([
    ['an engine that is not one', aRow('conv-1', 'Not An Engine!')],
    ['an empty id', aRow('')],
    ['an id with whitespace', aRow('conv 1')],
  ])('answers null for %s without asking the history', async (_case, row) => {
    const { find, store } = aStore(titled('never read'));

    await expect(anAdapter(store).adapter.titleOf(row)).resolves.toBeNull();
    expect(find).not.toHaveBeenCalled();
  });

  it('trusts a title for its time to live, and asks again after it', async () => {
    const { find, store } = aStore(titled('Fix the build'));
    const { adapter, clock } = anAdapter(store);

    await adapter.titleOf(aRow());
    clock.advance(TITLE_TTL_MS - 1);
    await expect(adapter.titleOf(aRow())).resolves.toBe('Fix the build');
    expect(find).toHaveBeenCalledTimes(1);

    clock.advance(1);
    await adapter.titleOf(aRow());
    expect(find).toHaveBeenCalledTimes(2);
  });

  it('caches a conversation that is gone too', async () => {
    const { find, store } = aStore(() => Promise.resolve(null));
    const { adapter } = anAdapter(store);

    await adapter.titleOf(aRow());
    await expect(adapter.titleOf(aRow())).resolves.toBeNull();
    expect(find).toHaveBeenCalledTimes(1);
  });

  it('answers null and logs warn when the history fails, and asks again next time — S-43', async () => {
    const { find, store } = aStore(() => Promise.reject(new Error('the disk is gone')));
    const { adapter, log } = anAdapter(store);

    await expect(adapter.titleOf(aRow())).resolves.toBeNull();
    await adapter.titleOf(aRow());

    expect(log.withOp('usage.conversationTitle')[0]).toMatchObject({
      level: 'warn',
      engine: 'claude',
    });
    expect(find).toHaveBeenCalledTimes(2);
  });

  it('never keeps more than its size, the oldest going first', async () => {
    const { find, store } = aStore(titled('a title'));
    const { adapter } = anAdapter(store);

    for (let index = 0; index <= TITLE_CACHE_SIZE; index += 1) {
      await adapter.titleOf(aRow(`conv-${String(index)}`));
    }
    expect(find).toHaveBeenCalledTimes(TITLE_CACHE_SIZE + 1);

    await adapter.titleOf(aRow(`conv-${String(TITLE_CACHE_SIZE)}`));
    expect(find).toHaveBeenCalledTimes(TITLE_CACHE_SIZE + 1);

    await adapter.titleOf(aRow('conv-0'));
    expect(find).toHaveBeenCalledTimes(TITLE_CACHE_SIZE + 2);
  });

  it('refreshes the place of a conversation asked again once its title expired', async () => {
    const { find, store } = aStore(titled('a title'));
    const { adapter, clock } = anAdapter(store);

    await adapter.titleOf(aRow('conv-first'));
    clock.advance(TITLE_TTL_MS);
    await adapter.titleOf(aRow('conv-first'));
    for (let index = 1; index < TITLE_CACHE_SIZE; index += 1) {
      await adapter.titleOf(aRow(`conv-${String(index)}`));
    }
    const asked = find.mock.calls.length;

    await adapter.titleOf(aRow('conv-first'));
    expect(find).toHaveBeenCalledTimes(asked);
  });
});
