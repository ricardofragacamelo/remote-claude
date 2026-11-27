import { z } from 'zod';

import type { DeviceHistoryPayload } from '@remote-claude/contracts';

import type { DeviceHistory, DisclosedAuditRecord } from '@application/audit';
import { pageQuery } from '../audit/audit.dto';
import { toAuditEventDto } from '../audit/audit-events.dto';

/**
 * What `GET /devices/:deviceId/history` may be asked: where the page of answers starts and how long
 * it is, exactly as the trail pages — an opaque cursor, a `limit` from 1 to 100 (S-65).
 */
export const deviceHistoryQuerySchema = z.object(pageQuery).strict();

export type DeviceHistoryQuery = z.infer<typeof deviceHistoryQuerySchema>;

/** One answer given from the device: the session, the tool, the decision, the instant. */
function toAnswerDto({
  entry,
  kind,
}: DisclosedAuditRecord): DeviceHistoryPayload['answers'][number] {
  return {
    id: entry.id,
    sessionId: entry.sessionId.value,
    toolName: entry.toolName,
    kind,
    // Only a decision names a device — the CHECK keeps a `recorded` entry from ever having one.
    decision: entry.decision === 'denied' ? 'denied' : 'allowed',
    at: entry.at.toISOString(),
  };
}

/** The transport shape of a device's history. */
export function toDeviceHistoryDto(history: DeviceHistory): DeviceHistoryPayload {
  return {
    events: history.events.map(toAuditEventDto),
    answers: history.answers.records.map(toAnswerDto),
    nextCursor: history.answers.nextCursor === null ? null : String(history.answers.nextCursor),
  };
}
