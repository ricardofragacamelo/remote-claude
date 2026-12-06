import type {
  AuditInvocationReader,
  EventLookup,
  EventPageRequest,
  InvocationCounts,
  InvocationFacets,
  InvocationFilter,
  InvocationGroup,
  InvocationLookup,
  InvocationPage,
  InvocationPageRequest,
  LiveSessionLookup,
  SessionOrigin,
  TimelineEvent,
  AuditNotice,
} from '@application/audit';
import { AuditEntry } from '@domain/audit';
import type { AuditEntryDraft, InvocationLine } from '@domain/audit';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';

export const OWNER = UserId.create('auth|owner');
export const SESSION = SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ');

let minted = 0;

/** One line of the trail, as a reader hands it over. */
export function aLine(
  seq: number,
  overrides: Partial<AuditEntryDraft> & Pick<AuditEntryDraft, 'decision'>,
): InvocationLine {
  minted += 1;
  const concluded = overrides.decision === 'concluded';
  return {
    seq,
    traceId: null,
    entry: AuditEntry.record({
      id: `01JF0000000000000000000${String(minted).padStart(3, '0')}`,
      userId: OWNER,
      sessionId: SESSION,
      toolUseId: `tu-${String(seq)}`,
      toolName: 'Bash',
      toolKind: 'shell',
      input: concluded ? {} : { command: 'pnpm test' },
      origin: { deviceId: null, ip: null },
      at: new Date(Date.UTC(2026, 11, 5, 10, 0, seq)),
      ...overrides,
    }),
  };
}

/** One invocation of a page, recorded at `seq`, its position the anchor's. */
export function aGroup(
  seq: number,
  lines: readonly InvocationLine[] = [aLine(seq, { decision: 'recorded', tracksOutcome: true })],
): InvocationGroup {
  return { position: { phase: 'keyed', key: null, seq }, lines };
}

export function anEvent(seq: number, second: number): TimelineEvent {
  return {
    seq,
    id: `01JF00000000000000000E${String(seq).padStart(4, '0')}`,
    kind: 'device.approved',
    subjectId: 'device-1',
    subjectLabel: 'Pixel 8',
    details: null,
    at: new Date(Date.UTC(2026, 11, 5, 10, 0, second)),
  };
}

const ZERO_OUTCOMES = { succeeded: 0, failed: 0, interrupted: 0, refused: 0 };

/** A reader that answers what each test planted, and remembers what it was asked. */
export class FakeInvocationReader implements AuditInvocationReader {
  groups: InvocationGroup[] = [];
  more = false;
  events_: TimelineEvent[] = [];
  eventsMore = false;
  lookupAnswer: InvocationLookup = { found: 'none' };
  eventAnswer: EventLookup = { found: 'none' };
  cutoff: Date | null = null;
  origins = new Map<string, SessionOrigin>();
  folderSessions: string[] = [];
  countsAnswer: InvocationCounts = {
    total: 0,
    allowed: 0,
    denied: 0,
    outcomes: ZERO_OUTCOMES,
    byKind: [],
    byFolder: [],
    unfoldered: [],
    owed: [],
  };
  facetsAnswer: InvocationFacets = { sessions: [], tools: [] };
  /** Pages answered in order, one per call, before `groups`/`more` are. */
  pageAnswers: InvocationPage[] = [];
  readonly pages: InvocationPageRequest[] = [];
  readonly eventPages: EventPageRequest[] = [];
  readonly countFilters: InvocationFilter[] = [];

  head(): Promise<{ entries: number; events: number }> {
    return Promise.resolve({ entries: 500, events: 70 });
  }

  noticesSince(): Promise<readonly AuditNotice[]> {
    return Promise.resolve([]);
  }

  page(request: InvocationPageRequest): Promise<InvocationPage> {
    this.pages.push(request);
    return Promise.resolve(
      this.pageAnswers.shift() ?? { groups: this.groups.slice(0, request.limit), more: this.more },
    );
  }

  lookup(): Promise<InvocationLookup> {
    return Promise.resolve(this.lookupAnswer);
  }

  lookupByToolUse(): Promise<InvocationLookup> {
    return Promise.resolve(this.lookupAnswer);
  }

  counts(filter: InvocationFilter): Promise<InvocationCounts> {
    this.countFilters.push(filter);
    return Promise.resolve(this.countsAnswer);
  }

  facets(): Promise<InvocationFacets> {
    return Promise.resolve(this.facetsAnswer);
  }

  originsOf(sessionIds: readonly string[]): Promise<ReadonlyMap<string, SessionOrigin>> {
    return Promise.resolve(
      new Map(
        sessionIds.flatMap((id) => {
          const origin = this.origins.get(id);
          return origin === undefined ? [] : [[id, origin] as const];
        }),
      ),
    );
  }

  sessionsIn(): Promise<readonly string[]> {
    return Promise.resolve(this.folderSessions);
  }

  events(request: EventPageRequest): Promise<{ events: readonly TimelineEvent[]; more: boolean }> {
    this.eventPages.push(request);
    return Promise.resolve({ events: this.events_.slice(0, request.limit), more: this.eventsMore });
  }

  event(): Promise<EventLookup> {
    return Promise.resolve(this.eventAnswer);
  }

  lastCutoff(): Promise<Date | null> {
    return Promise.resolve(this.cutoff);
  }

  lastPurgeAt(): Promise<Date | null> {
    return Promise.resolve(new Date('2026-12-01T00:00:00.000Z'));
  }

  oldestAt(): Promise<Date | null> {
    return Promise.resolve(new Date('2026-09-06T00:00:00.000Z'));
  }
}

/** Live sessions and open questions, as each test says. */
export class FakeLive implements LiveSessionLookup {
  readonly live = new Set<string>();
  readonly open = new Map<string, Set<string>>();

  isLive(sessionId: string): boolean {
    return this.live.has(sessionId);
  }

  awaiting(sessionId: string): ReadonlySet<string> {
    return this.open.get(sessionId) ?? new Set();
  }
}
