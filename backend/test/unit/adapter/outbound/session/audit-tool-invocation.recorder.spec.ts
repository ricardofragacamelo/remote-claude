import { describe, expect, it } from 'vitest';

import { RecordToolInvocationUseCase } from '@application/audit';
import type { AuditRepository } from '@application/audit';
import { SessionChangeMemory } from '@application/session';
import type { ToolInvocation } from '@application/session';
import type { AuditEntry } from '@domain/audit';
import { SessionId } from '@domain/session';
import { AuditToolInvocationRecorder } from '@adapter/outbound/session/audit-tool-invocation.recorder';
import { PendingInvocations } from '@adapter/outbound/session/pending-invocations';
import { aRegistry, aSession, SESSION_ID } from '../../../../support/builders/session.builder';
import { RecordingBroadcaster } from '../../../../support/fakes/recording-broadcaster';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../../support/fakes/sequential-ids';
import { claudeTool } from '../../../../support/builders/tool.builder';

const FILE = '/srv/projects/app/a.ts';

/** A trail that keeps what it is given — or refuses, when told to. */
class Trail implements AuditRepository {
  readonly entries: AuditEntry[] = [];
  failing = false;

  append(entry: AuditEntry): Promise<number | null> {
    if (this.failing) {
      return Promise.reject(new Error('the trail is down'));
    }
    this.entries.push(entry);
    return Promise.resolve(this.entries.length);
  }
}

const INPUT = { file_path: FILE, old_string: 'a', new_string: 'b' };

function anInvocation(overrides: Partial<ToolInvocation> = {}): ToolInvocation {
  return {
    sessionId: SessionId.create(SESSION_ID),
    toolUseId: 'toolu_1',
    toolName: 'Edit',
    input: INPUT,
    tool: claudeTool('Edit', INPUT),
    promptId: 'p1',
    at: new Date('2026-10-02T10:00:00.000Z'),
    ...overrides,
  };
}

function setUp(sessions = [aSession()]) {
  const trail = new Trail();
  const memory = new SessionChangeMemory();
  const pending = new PendingInvocations();
  const { registry } = aRegistry(sessions);
  const recorder = new AuditToolInvocationRecorder(
    new RecordToolInvocationUseCase(trail, new SequentialIds()),
    registry,
    new RecordingBroadcaster(),
    new RecordingLogger().logger,
    memory,
    pending,
  );

  return { trail, memory, registry, recorder, pending, session: sessions[0] };
}

/** The `PreToolUse` hook, joined to the trail — and to what the diffs of plan 08 remember (B-25). */
describe('the recorder of tool invocations', () => {
  it('remembers a file tool of a live session once it is on the trail', async () => {
    const { trail, memory, recorder, session } = setUp();

    await recorder.record(anInvocation());

    expect(trail.entries).toHaveLength(1);
    expect(session === undefined ? null : memory.toolOf(session, 'toolu_1')).toMatchObject({
      kind: 'file.edit',
      change: { path: FILE, op: 'edit', edits: [{ oldText: 'a', newText: 'b' }] },
    });
  });

  it('remembers nothing of an invocation the SDK gave no id, nor of a session already gone', async () => {
    const { memory, recorder, registry, session } = setUp();

    await recorder.record(anInvocation({ toolUseId: null }));
    registry.remove(SessionId.create(SESSION_ID));
    await recorder.record(anInvocation({ toolUseId: 'toolu_2' }));

    expect(session === undefined ? null : memory.toolOf(session, 'toolu_2')).toBeNull();
  });

  it('remembers nothing of a tool the trail could not take — and refuses it', async () => {
    const { trail, memory, recorder, session } = setUp();
    trail.failing = true;

    await expect(recorder.record(anInvocation())).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
    expect(session === undefined ? null : memory.toolOf(session, 'toolu_1')).toBeNull();
  });
});

describe('the link of an invocation — plan 14, B-09', () => {
  it('records the folder, the conversation and the turn, and that an outcome is owed — S-21, S-22', async () => {
    const { trail, recorder, pending } = setUp();

    await recorder.record(anInvocation());

    expect(trail.entries[0]?.link).toMatchObject({ promptId: 'p1', engine: 'claude' });
    expect(trail.entries[0]?.link.workspacePath).toEqual(expect.any(String));
    expect(trail.entries[0]?.link.conversationId).toEqual(expect.any(String));
    expect(trail.entries[0]?.tracksOutcome).toBe(true);
    // Remembered for its outcome, with the owner the line has (S-18).
    expect(pending.take(SessionId.create(SESSION_ID), 'toolu_1')?.userId.value).toBe(
      trail.entries[0]?.userId.value,
    );
  });

  it('a hook with no turn records a null turn, and the write still goes through — S-25', async () => {
    const { trail, recorder } = setUp();

    await recorder.record(anInvocation({ promptId: null }));

    expect(trail.entries[0]?.link.promptId).toBeNull();
  });

  it('a session already gone records the turn alone, and an invocation without an id is not remembered', async () => {
    const { trail, recorder, pending } = setUp([]);

    await recorder.record(anInvocation({ toolUseId: null }));

    expect(trail.entries[0]?.link).toEqual({
      workspacePath: null,
      engine: null,
      conversationId: null,
      promptId: 'p1',
    });
    expect(pending.take(SessionId.create(SESSION_ID), 'toolu_1')).toBeNull();
  });
});
