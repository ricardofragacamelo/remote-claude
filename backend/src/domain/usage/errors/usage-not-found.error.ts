import { DomainError } from '@domain/shared';

/**
 * A session or a conversation with no turn recorded here — or none at all (plan 16, B-10, S-41) —
 * `404`. The same answer for both: a session that never finished a turn has nothing to show.
 */
export class UsageNotFoundError extends DomainError {
  readonly code = 'NOT_FOUND';
  readonly messageKey = 'usage.error.notFound';

  constructor(readonly subject: string) {
    super(`no usage recorded for ${subject}`);
  }
}
