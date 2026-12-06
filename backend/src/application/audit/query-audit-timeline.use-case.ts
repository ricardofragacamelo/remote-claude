import type { ToolClassifiers } from '@application/engine';
import type { InvocationView } from './invocation-view';
import { assertOwnSession } from './own-session';
import { invocationOf, invocationView } from './invocation-view';
import type {
  AuditInvocationReader,
  InvocationFilter,
  InvocationGroup,
  InvocationPosition,
  InvocationSort,
  SessionOrigin,
  SortOrder,
  TimelineEvent,
} from './ports/audit-invocation.reader';
import type { LiveSessionLookup } from './ports/audit-lookups';
import type { AuditTrailReader } from './ports/audit-trail.reader';
import type { TimelineCursor, TimelineTypes } from './timeline-cursor';

/** What a page of the timeline asks for. */
export interface TimelineRequest extends Omit<InvocationFilter, 'folderSessions'> {
  readonly types: TimelineTypes;
  readonly sort: InvocationSort;
  readonly order: SortOrder;
  /** Where the previous page stopped, already checked against this sort; `null` on the first. */
  readonly cursor: TimelineCursor | null;
  readonly limit: number;
}

/** One item of the timeline: an invocation, or a fact of the account. */
export type TimelineItem =
  | { readonly type: 'invocation'; readonly invocation: InvocationView }
  | { readonly type: 'event'; readonly event: TimelineEvent };

export interface TimelinePage {
  readonly items: readonly TimelineItem[];
  readonly next: TimelineCursor | null;
  /** The head of both trails the snapshot was taken at — where the live trail follows from. */
  readonly head: { readonly entries: number; readonly events: number };
}

/** The filters only an invocation has: any of them leaves the facts of the account out (S-44). */
function hasInvocationOnlyFilter(request: TimelineRequest): boolean {
  return (
    request.kind !== null ||
    request.tool !== null ||
    request.decisions.length > 0 ||
    request.outcomes.length > 0 ||
    request.search !== null ||
    request.toolUseId !== null ||
    request.ruleId !== null
  );
}

/**
 * The timeline: invocations and account facts in one list, by moment (plan 14, D-03), or the
 * invocations alone in another order (D-11).
 *
 * Each trail is read by its own keyset under the snapshot's ceiling, and the two are interleaved by
 * the instant of each item; the cursor keeps the last item taken from each, so nothing repeats or
 * goes missing while somebody pages (S-43). With the clock set back, what can invert is the order of
 * presentation between the two sources — never an item (S-45).
 */
export class QueryAuditTimelineUseCase {
  constructor(
    private readonly invocations: AuditInvocationReader,
    private readonly trail: AuditTrailReader,
    private readonly classifiers: ToolClassifiers,
    private readonly live: LiveSessionLookup,
  ) {}

  /** @throws {AuditTrailForbiddenError} when the session filtered is somebody else's (S-38) */
  async execute(request: TimelineRequest): Promise<TimelinePage> {
    await assertOwnSession(this.trail, request.sessionId, request.userId);

    const head = request.cursor?.ceiling ?? (await this.invocations.head(request.userId));
    const read = await this.read(request, head);
    const merged = interleave(
      read.invocations.groups,
      read.events.events,
      request.order,
      request.limit,
    );

    return {
      items: await this.viewed(merged.items),
      head,
      next: nextCursorOf(request, head, read, merged),
    };
  }

  /** Both trails, each from where the cursor left it — or neither, when the request leaves it out. */
  private async read(request: TimelineRequest, head: Head): Promise<SourcesRead> {
    const withEvents =
      request.types.events && request.sort === 'moment' && !hasInvocationOnlyFilter(request);
    const withInvocations = request.types.invocations;
    const folderSessions =
      request.folder === null ? [] : await this.invocations.sessionsIn(request.folder);

    const [invocations, events] = await Promise.all([
      withInvocations
        ? this.invocationsAfter(request, head.entries, folderSessions)
        : Promise.resolve(EMPTY_INVOCATIONS),
      withEvents ? this.eventsAfter(request, head.events) : Promise.resolve(EMPTY_EVENTS),
    ]);

    return { invocations, events, withInvocations, withEvents };
  }

  private async invocationsAfter(
    request: TimelineRequest,
    ceiling: number,
    folderSessions: readonly string[],
  ): Promise<{ readonly groups: readonly InvocationGroup[]; readonly more: boolean }> {
    const after = request.cursor?.invocations ?? null;
    if (after === 'done') {
      return EMPTY_INVOCATIONS;
    }

    return this.invocations.page({
      ...request,
      folderSessions,
      ceiling,
      after,
      limit: request.limit,
    });
  }

  private async eventsAfter(
    request: TimelineRequest,
    ceiling: number,
  ): Promise<{ readonly events: readonly TimelineEvent[]; readonly more: boolean }> {
    const after = request.cursor?.events ?? null;
    if (after === 'done') {
      return EMPTY_EVENTS;
    }

    return this.invocations.events({
      userId: request.userId,
      folder: request.folder,
      sessionId: request.sessionId?.value ?? null,
      from: request.from,
      to: request.to,
      order: request.order,
      ceiling,
      after,
      limit: request.limit,
    });
  }

  /** Every group turned into what the client sees, the older lines placed by their origin. */
  private async viewed(items: readonly InterleavedItem[]): Promise<TimelineItem[]> {
    const assembled = items.map((item) =>
      item.type === 'event'
        ? item
        : { type: 'invocation' as const, invocation: invocationOf(item.group.lines, this.live) },
    );
    const unplaced = assembled.flatMap((item) =>
      item.type === 'invocation' && item.invocation.link.workspacePath === null
        ? [item.invocation.anchor.entry.sessionId.value]
        : [],
    );
    const origins: ReadonlyMap<string, SessionOrigin> =
      unplaced.length === 0 ? new Map() : await this.invocations.originsOf([...new Set(unplaced)]);
    const viewing = { classifiers: this.classifiers, live: this.live };

    return assembled.map((item) =>
      item.type === 'event'
        ? item
        : {
            type: 'invocation',
            invocation: invocationView(
              item.invocation,
              viewing,
              origins.get(item.invocation.anchor.entry.sessionId.value) ?? null,
            ),
          },
    );
  }
}

/** The head of both trails a snapshot was taken at. */
interface Head {
  readonly entries: number;
  readonly events: number;
}

/** What was read of each trail for one page, and which of them the page reads at all. */
interface SourcesRead {
  readonly invocations: { readonly groups: readonly InvocationGroup[]; readonly more: boolean };
  readonly events: { readonly events: readonly TimelineEvent[]; readonly more: boolean };
  readonly withInvocations: boolean;
  readonly withEvents: boolean;
}

/** Whether a trail the page reads has something past it — in the database, or not taken here. */
function left(read: boolean, more: boolean, notTaken: boolean): boolean {
  return read && (more || notTaken);
}

/** The cursor of the page after this one — `null` when neither trail has anything left. */
function nextCursorOf(
  request: TimelineRequest,
  head: Head,
  read: SourcesRead,
  merged: Interleaved,
): TimelineCursor | null {
  const invocationsLeft = left(read.withInvocations, read.invocations.more, merged.leftInvocations);
  const eventsLeft = left(read.withEvents, read.events.more, merged.leftEvents);
  if (!invocationsLeft && !eventsLeft) {
    return null;
  }

  return {
    sort: request.sort,
    order: request.order,
    types: request.types,
    ceiling: head,
    invocations: nextOf(request.cursor?.invocations, merged.lastInvocation, invocationsLeft),
    events: nextOf(request.cursor?.events, merged.lastEvent, eventsLeft),
  };
}

const EMPTY_INVOCATIONS = { groups: [], more: false } as const;
const EMPTY_EVENTS = { events: [], more: false } as const;

/**
 * The position a trail resumes from: the last item taken from it, or — when the page took none —
 * where it already was; `done` once nothing is left in it.
 */
function nextOf<T>(
  previous: T | 'done' | null | undefined,
  last: T | null,
  left: boolean,
): T | 'done' | null {
  if (!left) {
    return 'done';
  }

  return last ?? previous ?? null;
}

type InterleavedItem =
  | { readonly type: 'invocation'; readonly group: InvocationGroup }
  | { readonly type: 'event'; readonly event: TimelineEvent };

interface Interleaved {
  readonly items: InterleavedItem[];
  readonly lastInvocation: InvocationPosition | null;
  readonly lastEvent: number | null;
  readonly leftInvocations: boolean;
  readonly leftEvents: boolean;
}

/**
 * The two trails interleaved by instant, one page of them — the newest first, or the oldest.
 *
 * Each list is already in its trail's order; only which head goes next is decided here.
 */
function interleave(
  groups: readonly InvocationGroup[],
  events: readonly TimelineEvent[],
  order: SortOrder,
  limit: number,
): Interleaved {
  const items: InterleavedItem[] = [];
  let g = 0;
  let e = 0;

  while (items.length < limit && (g < groups.length || e < events.length)) {
    const group = groups[g];
    if (group !== undefined && groupGoesFirst(group, events[e], order)) {
      items.push({ type: 'invocation', group });
      g += 1;
    } else {
      items.push({ type: 'event', event: events[e] as TimelineEvent });
      e += 1;
    }
  }

  return {
    items,
    lastInvocation: groups[g - 1]?.position ?? null,
    lastEvent: events[e - 1]?.seq ?? null,
    leftInvocations: g < groups.length,
    leftEvents: e < events.length,
  };
}

/** Whether the invocation comes before the fact in this order — the invocation, on a tie. */
function groupGoesFirst(
  group: InvocationGroup,
  event: TimelineEvent | undefined,
  order: SortOrder,
): boolean {
  if (event === undefined) {
    return true;
  }
  const a = anchorAt(group).getTime();
  const b = event.at.getTime();
  return order === 'desc' ? a >= b : a <= b;
}

/** The instant of an invocation in the timeline: its anchor's. */
function anchorAt(group: InvocationGroup): Date {
  const lines = group.lines;
  let anchor = lines[0];
  for (const line of lines) {
    if (anchor === undefined || line.seq < anchor.seq) {
      anchor = line;
    }
  }
  return anchor?.entry.at ?? new Date(0);
}
