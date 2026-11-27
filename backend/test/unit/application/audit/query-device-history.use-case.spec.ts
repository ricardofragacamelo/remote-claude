import { describe, expect, it } from 'vitest';

import {
  DEVICE_HISTORY_EVENT_LIMIT,
  QueryAuditTrailUseCase,
  QueryDeviceHistoryUseCase,
} from '@application/audit';
import type { FindOwnDevice } from '@application/audit';
import { ToolClassifiers } from '@application/engine';
import { classifyTool } from '@adapter/outbound/engines/claude/tool-classifier';
import { AuditEntry, AuditEvent } from '@domain/audit';
import type { AuditEventKind } from '@domain/audit';
import { DeviceNotFoundError, UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { InMemoryAuditEventReader } from '../../../support/fakes/in-memory-audit-event.reader';
import { InMemoryAuditTrailReader } from '../../../support/fakes/in-memory-audit-trail.reader';

const owner = UserId.create('auth|owner');
const at = new Date('2026-11-27T12:00:00.000Z');
const classifiers = new ToolClassifiers([{ engine: 'claude', classify: classifyTool }], 'claude');

/** `auth`'s answer: the owner has `dev_1`, and nothing else. */
const findDevice: FindOwnDevice = (userId, deviceId) =>
  userId.equals(owner) && deviceId === 'dev_1'
    ? Promise.resolve({ id: 'dev_1' })
    : Promise.reject(new DeviceNotFoundError(deviceId));

function fact(
  seq: number,
  kind: AuditEventKind,
  subjectId = 'dev_1',
): { seq: number; event: AuditEvent } {
  return {
    seq,
    event: AuditEvent.record({
      id: `evt_${String(seq)}`,
      userId: owner,
      kind,
      subjectId,
      subjectLabel: 'Pixel 8',
      at: new Date(at.getTime() + seq),
    }),
  };
}

/** A decision entry, answered from `deviceId` — or from the browser, with `null`. */
function answer(
  seq: number,
  deviceId: string | null,
): Parameters<InMemoryAuditTrailReader['rows']['push']>[0] {
  return {
    seq,
    userId: owner,
    ruleId: null,
    entry: AuditEntry.record({
      id: `ent_${String(seq)}`,
      userId: owner,
      sessionId: SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ'),
      toolUseId: `tu-${String(seq)}`,
      toolName: 'Bash',
      input: { command: 'ls' },
      decision: 'allowed',
      origin: { deviceId: null, ip: null },
      at,
      verdict: {
        requestId: `req-${String(seq)}`,
        auto: false,
        ruleId: null,
        scope: 'once',
        resolvedBy: owner,
        resolvedFrom: deviceId === null ? 'web' : 'mobile',
        resolvedByDeviceId: deviceId,
      },
    }),
  };
}

function history(
  events: InMemoryAuditEventReader,
  trail: InMemoryAuditTrailReader,
): QueryDeviceHistoryUseCase {
  return new QueryDeviceHistoryUseCase(
    findDevice,
    events,
    new QueryAuditTrailUseCase(trail, classifiers),
  );
}

describe('QueryDeviceHistoryUseCase — plan 17, B-13', () => {
  // S-61
  it('lists the facts about the device, oldest first, and only its own — S-61', async () => {
    const events = new InMemoryAuditEventReader();
    events.rows.push(
      fact(1, 'device.registered'),
      fact(2, 'device.approved'),
      fact(3, 'device.registered', 'dev_other'),
      fact(4, 'device.renamed'),
      fact(5, 'permission.ruleGranted'),
      fact(6, 'device.pushTested'),
      fact(7, 'device.revoked'),
    );

    const read = await history(events, new InMemoryAuditTrailReader()).execute({
      userId: owner,
      deviceId: 'dev_1',
      before: null,
      limit: 50,
    });

    expect(read.events.map((record) => record.event.kind)).toEqual([
      'device.registered',
      'device.approved',
      'device.renamed',
      'device.pushTested',
      'device.revoked',
    ]);
  });

  // S-59, S-60, S-63
  it('lists only the answers given from this device, newest first — S-59, S-60, S-63', async () => {
    const trail = new InMemoryAuditTrailReader();
    trail.rows.push(
      answer(1, null),
      answer(2, 'dev_1'),
      answer(3, 'dev_other'),
      answer(4, 'dev_1'),
    );

    const read = await history(new InMemoryAuditEventReader(), trail).execute({
      userId: owner,
      deviceId: 'dev_1',
      before: null,
      limit: 50,
    });

    expect(read.answers.records.map((record) => record.entry.id)).toEqual(['ent_4', 'ent_2']);
    expect(read.answers.records[0]?.kind).toBe('shell');
    expect(read.answers.nextCursor).toBeNull();
  });

  // S-62
  it('pages the answers by keyset over seq', async () => {
    const trail = new InMemoryAuditTrailReader();
    trail.rows.push(answer(1, 'dev_1'), answer(2, 'dev_1'), answer(3, 'dev_1'));
    const query = history(new InMemoryAuditEventReader(), trail);

    const first = await query.execute({ userId: owner, deviceId: 'dev_1', before: null, limit: 2 });
    const second = await query.execute({
      userId: owner,
      deviceId: 'dev_1',
      before: first.answers.nextCursor,
      limit: 2,
    });

    expect(first.answers.records.map((record) => record.seq)).toEqual([3, 2]);
    expect(second.answers.records.map((record) => record.seq)).toEqual([1]);
    expect(second.answers.nextCursor).toBeNull();
  });

  // S-64, S-66
  it("answers not found for a device that is not the caller's, and reads nothing — S-64, S-66", async () => {
    const events = new InMemoryAuditEventReader();
    events.rows.push(fact(1, 'device.registered', 'dev_gone'));

    await expect(
      history(events, new InMemoryAuditTrailReader()).execute({
        userId: owner,
        deviceId: 'dev_gone',
        before: null,
        limit: 50,
      }),
    ).rejects.toThrow(DeviceNotFoundError);
  });

  it('keeps the newest thousand facts of a device that has more', async () => {
    const events = new InMemoryAuditEventReader();
    for (let seq = 1; seq <= DEVICE_HISTORY_EVENT_LIMIT + 2; seq += 1) {
      events.rows.push(fact(seq, 'device.pushTested'));
    }

    const read = await history(events, new InMemoryAuditTrailReader()).execute({
      userId: owner,
      deviceId: 'dev_1',
      before: null,
      limit: 50,
    });

    expect(read.events).toHaveLength(DEVICE_HISTORY_EVENT_LIMIT);
    expect(read.events[0]?.seq).toBe(3);
    expect(read.events.at(-1)?.seq).toBe(DEVICE_HISTORY_EVENT_LIMIT + 2);
  });
});
