import type { ToolClassifiers } from '@application/engine';
import { TOOL_OUTCOME_STATUSES } from '@domain/audit';
import type { ToolOutcomeStatus } from '@domain/audit';
import { ConversationRef } from '@domain/engine';
import type { ToolLabel } from '@domain/engine';
import type { UserId } from '@domain/auth';
import type {
  AuditInvocationReader,
  InvocationFacets,
  InvocationFilter,
} from './ports/audit-invocation.reader';
import type { ConversationTitleLookup, LiveSessionLookup } from './ports/audit-lookups';
import type { AuditTrailReader } from './ports/audit-trail.reader';
import { assertOwnSession } from './own-session';

/** The counts of a period, for the header of the screen (plan 14, B-12). */
export interface AuditSummary {
  readonly total: number;
  readonly byDecision: {
    readonly notAsked: number;
    readonly allowed: number;
    readonly denied: number;
  };
  readonly byOutcome: Readonly<Record<ToolOutcomeStatus | 'none', number>>;
  /** The invocations running now: owing an outcome, in a session alive in this process. */
  readonly running: number;
  readonly byKind: readonly { readonly kind: string | null; readonly count: number }[];
  readonly byFolder: readonly { readonly folder: string | null; readonly count: number }[];
  /** The oldest line still kept — what the retention left (S-54). */
  readonly oldestAvailable: Date | null;
  /** When the purge last took something — never how much: that is the machine's (S-55). */
  readonly lastPurgeAt: Date | null;
}

/** What the selectors offer (plan 14, B-12). */
export interface AuditFacets {
  readonly sessions: readonly {
    readonly sessionId: string;
    readonly folder: string | null;
    readonly title: string | null;
    readonly conversation: ConversationRef | null;
    readonly firstAt: Date;
    readonly lastAt: Date;
    readonly count: number;
  }[];
  readonly kinds: readonly {
    readonly kind: string | null;
    readonly count: number;
    readonly tools: readonly {
      readonly native: string;
      readonly engine: string | null;
      readonly label: ToolLabel;
      readonly count: number;
    }[];
  }[];
  readonly folders: readonly { readonly folder: string | null; readonly count: number }[];
}

/** How many titles are read at once, at most: one read of the engine per conversation (S-53). */
const TITLE_READS = 8;

/**
 * The summary and the facets of a period (plan 14, B-12).
 *
 * The counts are of the same invocations the list brings with the same filter (S-49); a period with
 * nothing is zeros, never an error (S-50). The titles are read from the engine through `transcript`
 * at the moment they are shown, with its cache — an engine that cannot be read leaves the session
 * without a title, with its folder and dates (S-52).
 */
export class QueryAuditSummaryUseCase {
  constructor(
    private readonly reader: AuditInvocationReader,
    private readonly trail: AuditTrailReader,
    private readonly classifiers: ToolClassifiers,
    private readonly live: LiveSessionLookup,
    private readonly titles: ConversationTitleLookup,
  ) {}

  /** @throws {AuditTrailForbiddenError} when the session filtered is somebody else's */
  async summary(filter: Omit<InvocationFilter, 'folderSessions'>): Promise<AuditSummary> {
    await assertOwnSession(this.trail, filter.sessionId, filter.userId);

    const folderSessions =
      filter.folder === null ? [] : await this.reader.sessionsIn(filter.folder);
    const [counts, oldestAvailable, lastPurgeAt] = await Promise.all([
      this.reader.counts({ ...filter, folderSessions }),
      this.reader.oldestAt(filter.userId),
      this.reader.lastPurgeAt(),
    ]);
    const concluded = TOOL_OUTCOME_STATUSES.reduce(
      (sum, status) => sum + counts.outcomes[status],
      0,
    );

    return {
      total: counts.total,
      byDecision: {
        notAsked: counts.total - counts.allowed - counts.denied,
        allowed: counts.allowed,
        denied: counts.denied,
      },
      byOutcome: { ...counts.outcomes, none: counts.total - concluded },
      running: counts.owed
        .filter((owed) => this.live.isLive(owed.sessionId))
        .reduce((sum, owed) => sum + owed.count, 0),
      byKind: counts.byKind,
      byFolder: await this.folders(counts.byFolder, counts.unfoldered),
      oldestAvailable,
      lastPurgeAt,
    };
  }

  async facets(userId: UserId, from: Date | null, to: Date | null): Promise<AuditFacets> {
    const facets = await this.reader.facets(userId, from, to);
    const unplaced = facets.sessions
      .filter((session) => session.folder === null || session.conversationId === null)
      .map((session) => session.sessionId);
    const origins = unplaced.length === 0 ? new Map() : await this.reader.originsOf(unplaced);

    const sessions = facets.sessions.map((session) => {
      const origin = origins.get(session.sessionId) ?? null;
      const conversation =
        session.engine !== null && session.conversationId !== null
          ? ConversationRef.parse(session.engine, session.conversationId)
          : origin === null
            ? null
            : ConversationRef.parse(origin.engine, origin.conversationId);

      return { ...session, folder: session.folder ?? origin?.folder ?? null, conversation };
    });
    const titles = await this.titlesOf(
      sessions.flatMap((s) => (s.conversation === null ? [] : [s.conversation])),
    );

    return {
      sessions: sessions.map(({ sessionId, folder, conversation, firstAt, lastAt, count }) => ({
        sessionId,
        folder,
        conversation,
        title: conversation === null ? null : (titles.get(conversation.key) ?? null),
        firstAt,
        lastAt,
        count,
      })),
      kinds: this.kindsOf(facets.tools),
      folders: tally(sessions.map((session) => [session.folder, session.count])),
    };
  }

  /** The counts by folder, with the older lines placed by their session's origin. */
  private async folders(
    recorded: readonly { readonly folder: string; readonly count: number }[],
    unfoldered: readonly { readonly sessionId: string; readonly count: number }[],
  ): Promise<{ readonly folder: string | null; readonly count: number }[]> {
    const origins =
      unfoldered.length === 0
        ? new Map()
        : await this.reader.originsOf(unfoldered.map((entry) => entry.sessionId));

    return tally([
      ...recorded.map((entry): [string | null, number] => [entry.folder, entry.count]),
      ...unfoldered.map((entry): [string | null, number] => [
        origins.get(entry.sessionId)?.folder ?? null,
        entry.count,
      ]),
    ]);
  }

  private kindsOf(tools: InvocationFacets['tools']): AuditFacets['kinds'] {
    const byKind = new Map<string | null, AuditFacets['kinds'][number]['tools'][number][]>();

    for (const tool of tools) {
      const list = byKind.get(tool.kind) ?? [];
      list.push({
        native: tool.native,
        engine: tool.engine,
        label: this.classifiers.classify(tool.engine, tool.native, {}).label,
        count: tool.count,
      });
      byKind.set(tool.kind, list);
    }

    return [...byKind.entries()]
      .map(([kind, list]) => ({
        kind,
        count: list.reduce((sum, tool) => sum + tool.count, 0),
        tools: list.sort((a, b) => b.count - a.count),
      }))
      .sort((a, b) => b.count - a.count);
  }

  /** The title of each conversation, a few reads at a time, each conversation once. */
  private async titlesOf(conversations: readonly ConversationRef[]): Promise<Map<string, string>> {
    const unique = [...new Map(conversations.map((ref) => [ref.key, ref])).values()];
    const titles = new Map<string, string>();

    for (let start = 0; start < unique.length; start += TITLE_READS) {
      const batch = unique.slice(start, start + TITLE_READS);
      const read = await Promise.all(batch.map((ref) => this.titles.titleOf(ref)));
      batch.forEach((ref, index) => {
        const title = read[index];
        if (title != null) {
          titles.set(ref.key, title);
        }
      });
    }

    return titles;
  }
}

/** Counts summed by key, the largest first. */
function tally(
  entries: readonly (readonly [string | null, number])[],
): { readonly folder: string | null; readonly count: number }[] {
  const sums = new Map<string | null, number>();
  for (const [folder, count] of entries) {
    sums.set(folder, (sums.get(folder) ?? 0) + count);
  }

  return [...sums.entries()]
    .map(([folder, count]) => ({ folder, count }))
    .sort((a, b) => b.count - a.count);
}
