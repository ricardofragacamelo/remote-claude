import type { ToolClassifiers } from '@application/engine';
import { AuditExportTooLargeError, AuditExportUnrecordedError } from '@domain/audit';
import type { UserId } from '@domain/auth';
import type { Clock, IdGenerator } from '@domain/shared';
import type { InvocationView } from './invocation-view';
import { invocationOf, placedViews } from './invocation-view';
import { assertOwnSession } from './own-session';
import type {
  AuditInvocationReader,
  InvocationFilter,
  InvocationPosition,
} from './ports/audit-invocation.reader';
import type { LiveSessionLookup } from './ports/audit-lookups';
import type { AuditTrailReader } from './ports/audit-trail.reader';
import type { RecordAuditEventUseCase } from './record-audit-event.use-case';

/** How many invocations one file carries, at most (plan 14, D-14, ADR-026). */
export const AUDIT_EXPORT_LIMIT = 10_000;

/** The formats an export is written in. */
export const EXPORT_FORMATS = ['jsonl', 'csv'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** How many invocations each read of an export takes. */
const EXPORT_PAGE = 100;

/** An export accepted and recorded, ready to be read page after page. */
export interface AuditExport {
  readonly count: number;
  /** The invocations, newest first, read until the end or until `stopped` says so (S-132). */
  pages(stopped: () => boolean): AsyncGenerator<readonly InvocationView[]>;
}

/** What starting an export needs: who, which invocations, in what format — and the filter as asked. */
export interface ExportAuditCommand {
  readonly filter: Omit<InvocationFilter, 'folderSessions'>;
  readonly format: ExportFormat;
  /** The filter as the request said it — what `audit.exported` records, never a line. */
  readonly asked: Readonly<Record<string, unknown>>;
}

/** What the export reads with. */
export interface ExportAuditDeps {
  readonly reader: AuditInvocationReader;
  readonly trail: Pick<AuditTrailReader, 'ownershipOf'>;
  readonly classifiers: ToolClassifiers;
  readonly live: LiveSessionLookup;
  readonly facts: Pick<RecordAuditEventUseCase, 'execute'>;
  readonly ids: IdGenerator;
  readonly clock: Clock;
}

/**
 * The trail as a file (plan 14, B-31, ADR-026): the invocations the list would bring with the same
 * filter, under the same allow-list of each kind.
 *
 * It counts first — past the ceiling, refused before a byte (S-128). It writes `audit.exported`, the
 * filter and the count, **before** the first byte: a trail that cannot write it exports nothing
 * (S-129). Exporting twice is two facts (S-133).
 */
export class ExportAuditUseCase {
  constructor(private readonly deps: ExportAuditDeps) {}

  /**
   * @throws {import('@domain/audit').AuditTrailForbiddenError} somebody else's session (S-134)
   * @throws {AuditExportTooLargeError} past the ceiling (S-128)
   * @throws {AuditExportUnrecordedError} the export could not be recorded (S-129)
   */
  async start(command: ExportAuditCommand): Promise<AuditExport> {
    const { reader } = this.deps;
    const { filter } = command;
    await assertOwnSession(this.deps.trail, filter.sessionId, filter.userId);
    const folderSessions = filter.folder === null ? [] : await reader.sessionsIn(filter.folder);
    const full: InvocationFilter = { ...filter, folderSessions };
    const { total: count } = await reader.counts(full);

    if (count > AUDIT_EXPORT_LIMIT) {
      throw new AuditExportTooLargeError(AUDIT_EXPORT_LIMIT, count);
    }

    await this.record(filter.userId, command, count);
    const { entries: ceiling } = await reader.head(filter.userId);

    return { count, pages: (stopped) => this.read(full, ceiling, stopped) };
  }

  private async record(userId: UserId, command: ExportAuditCommand, count: number): Promise<void> {
    try {
      await this.deps.facts.execute({
        userId,
        kind: 'audit.exported',
        subjectId: this.deps.ids.next(),
        subjectLabel: `${String(count)} · ${command.format}`,
        details: { format: command.format, count, filter: command.asked },
        at: this.deps.clock.now(),
      });
    } catch (cause) {
      throw new AuditExportUnrecordedError(cause);
    }
  }

  private async *read(
    filter: InvocationFilter,
    ceiling: number,
    stopped: () => boolean,
  ): AsyncGenerator<readonly InvocationView[]> {
    const { reader, classifiers, live } = this.deps;
    let after: InvocationPosition | null = null;

    while (!stopped()) {
      const page = await reader.page({
        ...filter,
        sort: 'moment',
        order: 'desc',
        ceiling,
        after,
        limit: EXPORT_PAGE,
      });
      yield await placedViews(
        page.groups.map((group) => invocationOf(group.lines, live)),
        reader,
        { classifiers, live },
      );
      const last = page.groups.at(-1);
      if (!page.more || last === undefined) {
        return;
      }
      after = last.position;
    }
  }
}
