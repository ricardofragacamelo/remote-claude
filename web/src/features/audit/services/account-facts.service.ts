import type { AuditEventFact, AuditEventPagePayload } from '@remote-claude/contracts';

import { api } from '@/shared/api/api';

/** One account fact, as `GET /audit-events` answers it — without the `subjectId`, which this
 * feature never shows: a fact names its subject by `subjectLabel`, and nothing of the real one. */
export type AccountFactDto = Pick<
  AuditEventFact,
  'id' | 'kind' | 'subjectLabel' | 'details' | 'at'
>;

type AuditEventPageDto = Pick<AuditEventPagePayload, 'nextCursor'> & {
  readonly events: readonly AccountFactDto[];
};

/** One page of facts as a section knows them, and the cursor of the next — `null` on the last. */
export interface AccountFactPage<F> {
  readonly facts: readonly F[];
  readonly nextCursor: string | null;
}

/**
 * One page of the caller's account facts whose kind starts with `kind`, newest first — `GET
 * /audit-events?kind=` —, each turned into what its section shows; a fact the section does not know
 * is left out. The owner is the caller, never a parameter; the cursor goes back exactly as it came.
 */
export async function fetchAccountFacts<F>(
  kind: string,
  cursor: string | null,
  toFact: (event: AccountFactDto) => F | null,
): Promise<AccountFactPage<F>> {
  const query = new URLSearchParams({ kind });

  if (cursor !== null) {
    query.set('cursor', cursor);
  }

  const page = await api.get<AuditEventPageDto>(`/audit-events?${query.toString()}`);

  return {
    facts: page.events.flatMap((event) => toFact(event) ?? []),
    nextCursor: page.nextCursor,
  };
}
