import { describe, expect, it } from 'vitest';

import { starterFields } from '@adapter/inbound/session-starter.payload';

describe('who opened a session, on the wire — plan 32, B-16; plan 38, B-05', () => {
  it('says a person, a run with its batch, or the assistant with its workflow', () => {
    expect(starterFields({ kind: 'human' })).toEqual({
      origin: 'human',
      workflowRunId: null,
      item: null,
    });
    expect(starterFields({ kind: 'workflow', runId: 'r1', item: 2, depth: 1 })).toEqual({
      origin: 'workflow',
      workflowRunId: 'r1',
      item: 2,
    });
    expect(starterFields({ kind: 'builder', workflowId: 'W1' })).toEqual({
      origin: 'builder',
      workflowRunId: null,
      item: null,
      workflowId: 'W1',
    });
  });

  it('names no workflow of an assistant that writes a new one — plan 41, S-35', () => {
    expect(starterFields({ kind: 'builder', workflowId: null })).toEqual({
      origin: 'builder',
      workflowRunId: null,
      item: null,
    });
  });
});
