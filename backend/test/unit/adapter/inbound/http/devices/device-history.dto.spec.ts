import { describe, expect, it } from 'vitest';

import {
  deviceHistoryQuerySchema,
  toDeviceHistoryDto,
} from '@adapter/inbound/http/devices/device-history.dto';
import type { DisclosedAuditRecord } from '@application/audit';
import { AuditEntry, AuditEvent } from '@domain/audit';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';

const owner = UserId.create('auth|owner');
const at = new Date('2026-11-27T12:00:00.000Z');

function decided(decision: 'allowed' | 'denied', seq: number): DisclosedAuditRecord {
  return {
    seq,
    traceId: null,
    disclosed: { command: 'ls' },
    kind: 'shell',
    entry: AuditEntry.record({
      id: `ent_${String(seq)}`,
      userId: owner,
      sessionId: SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ'),
      toolUseId: null,
      toolName: 'Bash',
      input: { command: 'ls' },
      decision,
      origin: { deviceId: null, ip: null },
      at,
    }),
  };
}

describe('the device history at the edge — plan 17, B-13', () => {
  // S-65
  it.each([
    ['a malformed cursor', { cursor: 'abc' }],
    ['a cursor with a leading zero', { cursor: '012' }],
    ['a limit of 0', { limit: '0' }],
    ['a limit of 101', { limit: '101' }],
    ['an unknown parameter', { kind: 'device.' }],
  ])('refuses %s — S-65', (_label, query) => {
    expect(deviceHistoryQuerySchema.safeParse(query).success).toBe(false);
  });

  it('takes no parameter, a cursor, and a limit from 1 to 100', () => {
    expect(deviceHistoryQuerySchema.safeParse({}).success).toBe(true);
    expect(deviceHistoryQuerySchema.safeParse({ cursor: '42', limit: '1' }).success).toBe(true);
    expect(deviceHistoryQuerySchema.safeParse({ limit: '100' }).success).toBe(true);
  });

  it('answers the facts and the answers — session, tool, kind, decision, instant — and the cursor', () => {
    const payload = toDeviceHistoryDto({
      events: [
        {
          seq: 1,
          event: AuditEvent.record({
            id: 'evt_1',
            userId: owner,
            kind: 'device.registered',
            subjectId: 'dev_1',
            subjectLabel: 'Pixel 8',
            at,
          }),
        },
      ],
      answers: { records: [decided('allowed', 9), decided('denied', 8)], nextCursor: 8 },
    });

    expect(payload.events).toEqual([
      {
        id: 'evt_1',
        kind: 'device.registered',
        subjectId: 'dev_1',
        subjectLabel: 'Pixel 8',
        details: null,
        at: at.toISOString(),
      },
    ]);
    expect(payload.answers).toEqual([
      {
        id: 'ent_9',
        sessionId: '01J0ABCDEFGHJKMNPQRSTVWXYZ',
        toolName: 'Bash',
        kind: 'shell',
        decision: 'allowed',
        at: at.toISOString(),
      },
      expect.objectContaining({ id: 'ent_8', decision: 'denied' }) as unknown,
    ]);
    expect(payload.nextCursor).toBe('8');
    expect(
      toDeviceHistoryDto({ events: [], answers: { records: [], nextCursor: null } }).nextCursor,
    ).toBeNull();
  });
});
