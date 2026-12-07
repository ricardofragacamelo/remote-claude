import { describe, expect, it } from 'vitest';

import { WorkspacePath } from '@domain/workspace';
import { SessionId } from '@domain/session';
import { ConversationRef } from '@domain/engine';
import { TestEngineAdapter } from '../../../fakes/engine/test-engine.adapter';
import { TEST_CAPABILITIES } from '../../../fakes/engine/test-capabilities';
import type { TestEngineSessionDeps } from '../../../fakes/engine/test-engine-session';

const deps = {} as TestEngineSessionDeps;

function sessionStart() {
  return {
    sessionId: SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ'),
    workspace: WorkspacePath.create('/srv/projects/app'),
    model: null,
    permissionMode: 'ask' as const,
    conversation: { ref: ConversationRef.create('test', 'c-1'), resumedFrom: null },
    onEvent: () => undefined,
    onClosed: () => undefined,
  };
}

describe('the capabilities of the test engine — plan 32, S-06', () => {
  it('has no structured output by default, so the core is seen never to ask for it', async () => {
    const engine = new TestEngineAdapter(deps);

    expect(engine.capabilities.structuredOutput).toBe(false);
    expect((await engine.describe()).capabilities.structuredOutput).toBe(false);
    expect((await engine.start(sessionStart())).capabilities).toBe(TEST_CAPABILITIES);
  });

  it('turns one on for a test that needs it, in the engine and in each of its sessions', async () => {
    const capabilities = { ...TEST_CAPABILITIES, structuredOutput: true };
    const engine = new TestEngineAdapter(deps, undefined, undefined, capabilities);

    expect((await engine.describe()).capabilities.structuredOutput).toBe(true);
    expect((await engine.start(sessionStart())).capabilities.structuredOutput).toBe(true);
  });
});
