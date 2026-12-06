import { describe, expect, it } from 'vitest';

import {
  AuthDeviceNameLookup,
  RegistryLiveSessionLookup,
  TranscriptConversationTitleLookup,
} from '@adapter/outbound/audit/audit-lookups.adapter';
import type { GetDeviceUseCase } from '@application/auth';
import { PermissionRegistry } from '@application/permission';
import type { TranscriptStore } from '@application/transcript';
import { DeviceNotFoundError, UserId } from '@domain/auth';
import { ConversationRef } from '@domain/engine';
import type { TranscriptSession } from '@domain/transcript';
import { aRegistry, aSession, SESSION_ID } from '../../../../support/builders/session.builder';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { PermissionRequest } from '@domain/permission';
import { SessionId } from '@domain/session';
import { claudeTool } from '../../../../support/builders/tool.builder';

function aPendingRequest(id: string, toolUseId: string | null): PermissionRequest {
  const at = new Date('2026-12-05T10:00:00.000Z');
  return PermissionRequest.open({
    id,
    sessionId: SessionId.create(SESSION_ID),
    userId: UserId.create('auth|owner'),
    projectPath: null,
    toolUseId,
    toolName: 'Bash',
    input: { command: 'ls' },
    tool: claudeTool('Bash', { command: 'ls' }),
    riskHint: 'read',
    requestedAt: at,
    expiresAt: new Date(at.getTime() + 60_000),
  });
}

const ref = ConversationRef.create('claude', 'c-1');

function storeAnswering(
  find: () => Promise<TranscriptSession | null>,
  calls: { n: number },
): TranscriptStore {
  return {
    find: () => {
      calls.n += 1;
      return find();
    },
  } as unknown as TranscriptStore;
}

/** What the reading of the trail asks other modules — plan 14, B-12, D-05. */
describe('the lookups of the trail', () => {
  it('a session of the registry is live; anything else is not', () => {
    const { registry } = aRegistry([aSession()]);
    const lookup = new RegistryLiveSessionLookup(registry, new PermissionRegistry());

    expect(lookup.isLive(SESSION_ID)).toBe(true);
    expect(lookup.isLive('01J0ABCDEFGHJKMNPQRSTVWXY9')).toBe(false);
    expect(lookup.isLive('not-a-session')).toBe(false);
    expect(lookup.awaiting('not-a-session').size).toBe(0);
    expect(lookup.awaiting(SESSION_ID).size).toBe(0);
  });

  it('the invocations a question is open about, and none for a question with no tool use', () => {
    const { registry } = aRegistry([aSession()]);
    const permissions = new PermissionRegistry();
    permissions.add(aPendingRequest('r1', 'tu-1'));
    permissions.add(aPendingRequest('r2', null));

    expect([...new RegistryLiveSessionLookup(registry, permissions).awaiting(SESSION_ID)]).toEqual([
      'tu-1',
    ]);
  });

  it('a hundred readings of one title read the engine once — S-53', async () => {
    const calls = { n: 0 };
    let release: (value: TranscriptSession | null) => void = () => undefined;
    const pending = new Promise<TranscriptSession | null>((resolve) => {
      release = resolve;
    });
    const lookup = new TranscriptConversationTitleLookup(
      storeAnswering(() => pending, calls),
      new RecordingLogger().logger,
    );

    const reads = Array.from({ length: 100 }, () => lookup.titleOf(ref));
    release({ summary: '  refactor the parser ' } as TranscriptSession);

    expect(new Set(await Promise.all(reads))).toEqual(new Set(['refactor the parser']));
    expect(calls.n).toBe(1);
  });

  it('an engine that cannot be read is no title, said in the log — S-52', async () => {
    const log = new RecordingLogger();
    const lookup = new TranscriptConversationTitleLookup(
      storeAnswering(() => Promise.reject(new Error('the engine is not installed')), { n: 0 }),
      log.logger,
    );

    expect(await lookup.titleOf(ref)).toBeNull();
    expect(log.lines.some((line) => line.level === 'warn')).toBe(true);
  });

  it('an empty summary, or a conversation the engine does not know, is no title', async () => {
    const empty = new TranscriptConversationTitleLookup(
      storeAnswering(() => Promise.resolve({ summary: '   ' } as TranscriptSession), { n: 0 }),
      new RecordingLogger().logger,
    );
    const unknown = new TranscriptConversationTitleLookup(
      storeAnswering(() => Promise.resolve(null), { n: 0 }),
      new RecordingLogger().logger,
    );

    expect(await empty.titleOf(ref)).toBeNull();
    expect(await unknown.titleOf(ref)).toBeNull();
  });

  it('a device by its name now; a device gone is no name, and anything else still fails', async () => {
    const owner = UserId.create('auth|owner');
    const devices = (outcome: () => Promise<unknown>) =>
      new AuthDeviceNameLookup({ execute: outcome } as unknown as GetDeviceUseCase);

    expect(
      await devices(() => Promise.resolve({ device: { displayName: 'Pixel 8' } })).nameOf(
        owner,
        'd',
      ),
    ).toBe('Pixel 8');
    expect(
      await devices(() => Promise.reject(new DeviceNotFoundError('d'))).nameOf(owner, 'd'),
    ).toBeNull();
    await expect(
      devices(() => Promise.reject(new Error('the database is down'))).nameOf(owner, 'd'),
    ).rejects.toThrow('the database is down');
  });
});
