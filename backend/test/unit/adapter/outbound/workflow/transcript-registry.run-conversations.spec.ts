import { describe, expect, it } from 'vitest';

import { TranscriptRegistryRunConversations } from '@adapter/outbound/workflow/transcript-registry.run-conversations';
import type { TranscriptStoreRegistry } from '@application/transcript';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

/** A registry with the agent `here`, whose store has the conversation `kept` only. */
function registry(): TranscriptStoreRegistry {
  return {
    has: (engine: string) => engine === 'here',
    conversation: (engine: string, id: string) => {
      if (id === 'malformed') {
        throw new Error('not an id this agent hands out');
      }
      return { engine, id };
    },
    find: (ref: { id: string }) => Promise.resolve(ref.id === 'kept' ? { ref } : null),
  } as unknown as TranscriptStoreRegistry;
}

describe('the conversation of an imported run — plan 33, B-17', () => {
  const conversations = new TranscriptRegistryRunConversations(
    registry(),
    new RecordingLogger().logger,
  );

  it('is available when this installation has it — S-105', async () => {
    expect(await conversations.available({ engine: 'here', id: 'kept' })).toBe(true);
  });

  it('is not when its store does not have it — S-106', async () => {
    expect(await conversations.available({ engine: 'here', id: 'elsewhere' })).toBe(false);
  });

  it('is not, without an error, for an agent this installation lacks or an id it never hands out — S-107', async () => {
    expect(await conversations.available({ engine: 'absent', id: 'kept' })).toBe(false);
    expect(await conversations.available({ engine: 'here', id: 'malformed' })).toBe(false);
  });
});
