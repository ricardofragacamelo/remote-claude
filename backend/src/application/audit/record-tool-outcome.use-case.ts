import { AuditEntry } from '@domain/audit';
import type { AuditEntryDraft, ToolOutcome } from '@domain/audit';
import type { IdGenerator } from '@domain/shared';
import { SILENT_FEED } from './ports/audit-feed';
import type { AuditNotifier } from './ports/audit-feed';
import type { AuditRepository } from './ports/audit.repository';

/** What recording one outcome needs: the invocation it ends, and how. */
export type RecordToolOutcomeCommand = Pick<
  AuditEntryDraft,
  'userId' | 'sessionId' | 'toolName' | 'toolKind' | 'link' | 'at'
> & {
  readonly toolUseId: string;
  readonly outcome: ToolOutcome;
};

/** What came of writing it: the line's `seq`, or why there is none. */
export type RecordToolOutcomeResult =
  | { readonly written: true; readonly seq: number | null }
  | { readonly written: false; readonly cause: unknown };

/**
 * Writes how an invocation ended — the `concluded` line (plan 14, D-01).
 *
 * **It never refuses and never throws.** The tool already ran, so there is nothing left to authorise;
 * a write that fails is the caller's to log, and the invocation reads "outcome not recorded" (S-11).
 * The line carries no input — `{}`, by a CHECK of the table — and no verdict: it is an account, not a
 * decision. A redelivered outcome collides with the line it repeats and writes nothing (S-12).
 */
export class RecordToolOutcomeUseCase {
  constructor(
    private readonly entries: AuditRepository,
    private readonly ids: IdGenerator,
    private readonly feed: AuditNotifier = SILENT_FEED,
  ) {}

  async execute(command: RecordToolOutcomeCommand): Promise<RecordToolOutcomeResult> {
    try {
      const seq = await this.entries.append(
        AuditEntry.record({
          ...command,
          id: this.ids.next(),
          input: {},
          decision: 'concluded',
          origin: { deviceId: null, ip: null },
        }),
      );

      if (seq !== null) {
        this.feed.publish(command.userId, { source: 'entries', seq, change: 'updated' });
      }
      return { written: true, seq };
    } catch (cause) {
      return { written: false, cause };
    }
  }
}
