import { AuditTrailForbiddenError } from '@domain/audit';
import type { UserId } from '@domain/auth';
import type { SessionId } from '@domain/session';
import type { AuditTrailReader } from './ports/audit-trail.reader';

/**
 * Refuses a filter by somebody else's session — `403`, the same rule for every reading of the trail
 * ([03 · D-17](../../../../docs/plans/03-rules-and-audit/decisions.md)). A session with no line at
 * all is an empty page: nothing says whose it is.
 *
 * @throws {AuditTrailForbiddenError} when every line of the session is another person's
 */
export async function assertOwnSession(
  trail: Pick<AuditTrailReader, 'ownershipOf'>,
  sessionId: SessionId | null,
  userId: UserId,
): Promise<void> {
  if (sessionId !== null && (await trail.ownershipOf(sessionId, userId)) === 'others') {
    throw new AuditTrailForbiddenError(sessionId.value);
  }
}
