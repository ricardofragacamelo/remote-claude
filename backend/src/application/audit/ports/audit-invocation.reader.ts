import type { InvocationLine, ToolOutcomeStatus } from '@domain/audit';
import type { UserId } from '@domain/auth';
import type { SessionId } from '@domain/session';
import type { AuditNotice } from './audit-feed';

/** What the list can be sorted by (plan 14, D-11). */
export const INVOCATION_SORTS = ['moment', 'duration', 'kind', 'folder'] as const;
export type InvocationSort = (typeof INVOCATION_SORTS)[number];

export const SORT_ORDERS = ['desc', 'asc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** The decision filter: the invocations nobody was asked about, and the ones allowed or denied. */
export const DECISION_FILTERS = ['notAsked', 'allowed', 'denied'] as const;
export type DecisionFilter = (typeof DECISION_FILTERS)[number];

/** The outcome filter: a status of the `concluded` line, or `none` for an invocation without one. */
export const OUTCOME_FILTERS = ['succeeded', 'failed', 'interrupted', 'refused', 'none'] as const;
export type OutcomeFilter = ToolOutcomeStatus | 'none';

/**
 * Which invocations, as every reading of them filters — the list, the summary and the export.
 *
 * Always scoped by the caller: there is no request that reaches somebody else's lines.
 */
export interface InvocationFilter {
  readonly userId: UserId;
  readonly sessionId: SessionId | null;
  /** The folder: the one recorded with the line, or — on an older line — its session's origin. */
  readonly folder: string | null;
  /** The sessions whose origin is `folder`, for the lines written before the folder was recorded. */
  readonly folderSessions: readonly string[];
  readonly kind: string | null;
  /** The engine's own name of the tool — opaque, compared for equality only. */
  readonly tool: string | null;
  readonly decisions: readonly DecisionFilter[];
  readonly outcomes: readonly OutcomeFilter[];
  /** A literal text, searched in the input: `%`, `_` and `\` mean themselves (S-66). */
  readonly search: string | null;
  readonly from: Date | null;
  readonly to: Date | null;
  readonly toolUseId: string | null;
  /** The invocations a rule answered — what "see in the trail" opens from a rule (plan 15). */
  readonly ruleId: string | null;
}

/**
 * Where a page stopped, in one sort: the last invocation it took.
 *
 * `keyed` while the invocations with the key last, `unkeyed` once only the ones without it are left —
 * they go to the end, both ways (S-156). `seq` is the line the order is driven by: the anchor, or the
 * `concluded` line when the sort is by duration.
 */
export interface InvocationPosition {
  readonly phase: 'keyed' | 'unkeyed';
  readonly key: string | number | null;
  readonly seq: number;
}

export interface InvocationPageRequest extends InvocationFilter {
  readonly sort: InvocationSort;
  readonly order: SortOrder;
  /** The highest `seq` of the snapshot the first page fixed: nothing past it enters (D-11). */
  readonly ceiling: number;
  readonly after: InvocationPosition | null;
  readonly limit: number;
}

/** One invocation of a page: every line of it, and where it sits in the order. */
export interface InvocationGroup {
  readonly position: InvocationPosition;
  readonly lines: readonly InvocationLine[];
}

export interface InvocationPage {
  readonly groups: readonly InvocationGroup[];
  /** Whether there is more after the last group. */
  readonly more: boolean;
}

/** The lines of one invocation found by the id of one of its lines — or whose they are. */
export type InvocationLookup =
  | { readonly found: 'mine'; readonly lines: readonly InvocationLine[] }
  | { readonly found: 'others' }
  | { readonly found: 'none' };

/** The counts of a period (B-12): only invocations, the same the list would bring. */
export interface InvocationCounts {
  readonly total: number;
  readonly allowed: number;
  readonly denied: number;
  readonly outcomes: Readonly<Record<ToolOutcomeStatus, number>>;
  readonly byKind: readonly { readonly kind: string | null; readonly count: number }[];
  /** By the folder each line recorded; the lines without one by session, to be placed by origin. */
  readonly byFolder: readonly { readonly folder: string; readonly count: number }[];
  readonly unfoldered: readonly { readonly sessionId: string; readonly count: number }[];
  /** The invocations that owe an outcome and were not refused, by session: the live ones run. */
  readonly owed: readonly { readonly sessionId: string; readonly count: number }[];
}

/** What the selectors offer (B-12). */
export interface InvocationFacets {
  readonly sessions: readonly {
    readonly sessionId: string;
    readonly folder: string | null;
    readonly engine: string | null;
    readonly conversationId: string | null;
    readonly firstAt: Date;
    readonly lastAt: Date;
    readonly count: number;
  }[];
  readonly tools: readonly {
    readonly kind: string | null;
    readonly native: string;
    readonly engine: string | null;
    readonly count: number;
  }[];
}

/** Where a session was opened, by `session_origins` — for the lines older than the recorded link. */
export interface SessionOrigin {
  readonly folder: string;
  readonly engine: string;
  readonly conversationId: string;
}

/** Which fact of the account, as the timeline filters them. */
export interface EventFilter {
  readonly userId: UserId;
  readonly folder: string | null;
  readonly sessionId: string | null;
  readonly from: Date | null;
  readonly to: Date | null;
}

export interface EventPageRequest extends EventFilter {
  readonly order: SortOrder;
  readonly ceiling: number;
  readonly after: number | null;
  readonly limit: number;
}

/** One fact of the account, as the timeline reads it — the kind raw, known or not (S-46). */
export interface TimelineEvent {
  readonly seq: number;
  readonly id: string;
  readonly kind: string;
  readonly subjectId: string;
  readonly subjectLabel: string;
  readonly details: Readonly<Record<string, unknown>> | null;
  readonly at: Date;
}

export type EventLookup =
  | { readonly found: 'mine'; readonly event: TimelineEvent }
  | { readonly found: 'others' }
  | { readonly found: 'none' };

/** The two trails, by the name the purge registers them under. */
export type TrailName = 'entries' | 'events';

/**
 * How the trail is read as invocations and facts (plan 14, B-10…B-13).
 *
 * A port of its own, wired only into `AuditQueryModule`: nobody that writes to the trail receives it
 * (S-71). Every method is scoped by the caller, except the two that answer whose a line is — and they
 * answer only that.
 */
export interface AuditInvocationReader {
  /** The highest `seq` of each trail of the user — the head the snapshot and the live trail start at. */
  head(userId: UserId): Promise<{ readonly entries: number; readonly events: number }>;

  page(request: InvocationPageRequest): Promise<InvocationPage>;

  /**
   * What was written to the user's trails past a head, as notices — never the lines (plan 14, D-12):
   * at most `limit` of each trail, in `seq` order, for a follow to send again what it missed.
   */
  noticesSince(
    userId: UserId,
    after: { readonly entries: number; readonly events: number },
    limit: number,
  ): Promise<readonly AuditNotice[]>;

  /** The invocation one of whose lines has this id, every line of it, read now. */
  lookup(userId: UserId, entryId: string): Promise<InvocationLookup>;

  lookupByToolUse(
    userId: UserId,
    sessionId: SessionId,
    toolUseId: string,
  ): Promise<InvocationLookup>;

  counts(filter: InvocationFilter): Promise<InvocationCounts>;

  facets(userId: UserId, from: Date | null, to: Date | null): Promise<InvocationFacets>;

  /** Where each of these sessions was opened, by its origin. */
  originsOf(sessionIds: readonly string[]): Promise<ReadonlyMap<string, SessionOrigin>>;

  /** The sessions opened in `folder`, by their origin. */
  sessionsIn(folder: string): Promise<readonly string[]>;

  events(
    request: EventPageRequest,
  ): Promise<{ readonly events: readonly TimelineEvent[]; readonly more: boolean }>;

  event(userId: UserId, eventId: string): Promise<EventLookup>;

  /** The latest cutoff the purge reached in a trail, or `null` when it never purged anything. */
  lastCutoff(trail: TrailName): Promise<Date | null>;

  /** When the purge last took something, in either trail — never how much (S-55). */
  lastPurgeAt(): Promise<Date | null>;

  /** The instant of the user's oldest line still kept. */
  oldestAt(userId: UserId): Promise<Date | null>;
}

export const AUDIT_INVOCATION_READER = Symbol('AuditInvocationReader');
