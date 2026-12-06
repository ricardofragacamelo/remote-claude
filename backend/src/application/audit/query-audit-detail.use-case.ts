import type { ToolClassifiers } from '@application/engine';
import {
  AuditEntryNotFoundError,
  AuditEntryPurgedError,
  AuditTrailForbiddenError,
  ulidInstant,
} from '@domain/audit';
import type { AuditDecision, InvocationLine, ToolOutcome } from '@domain/audit';
import type { UserId } from '@domain/auth';
import type { PermissionOrigin, PermissionScope } from '@domain/permission';
import { diffableChangeOf, DiffNotApplicableError, recordedDiffOf } from '@domain/session';
import type { SessionId, ToolDiff } from '@domain/session';
import type { InvocationView } from './invocation-view';
import { invocationOf, invocationView, verdictFields } from './invocation-view';
import type {
  AuditInvocationReader,
  InvocationLookup,
  TimelineEvent,
  TrailName,
} from './ports/audit-invocation.reader';
import type { DeviceNameLookup, LiveSessionLookup } from './ports/audit-lookups';

/** One line of an invocation's story, as the detail tells it (plan 14, B-13, S-56). */
export interface InvocationStep {
  readonly entryId: string;
  readonly step: AuditDecision;
  readonly at: Date;
  readonly traceId: string | null;
  readonly auto: boolean | null;
  readonly ruleId: string | null;
  readonly scope: PermissionScope | null;
  readonly resolvedFrom: PermissionOrigin | null;
  /** Whether a person answered — always the caller, the only one who answers their own (D-06). */
  readonly answeredByYou: boolean;
  readonly deviceId: string | null;
  /** The device's name now — it can have been renamed; the identity does not change. */
  readonly deviceName: string | null;
  /** The address of the connection that answered (D-06) — shown only to its owner (S-154). */
  readonly ip: string | null;
  readonly outcome: ToolOutcome | null;
}

export interface InvocationDetail {
  readonly invocation: InvocationView;
  readonly steps: readonly InvocationStep[];
  /**
   * Whether its session runs in this process now — where the full diff, with the files around the
   * call, still is (plan 14, B-28, S-123).
   */
  readonly sessionLive: boolean;
}

/**
 * One invocation, or one fact of the account, by its permanent address (plan 14, B-13, D-07).
 *
 * `403` when it is somebody else's; `410` when the instant its ULID was minted at is older than the
 * latest cutoff the purge reached in that trail — it existed, and the retention took it; `404`
 * otherwise. Never how many lines the purge took (S-55).
 */
export class QueryAuditDetailUseCase {
  constructor(
    private readonly reader: AuditInvocationReader,
    private readonly classifiers: ToolClassifiers,
    private readonly live: LiveSessionLookup,
    private readonly devices: DeviceNameLookup,
  ) {}

  /**
   * @throws {AuditTrailForbiddenError} `403`
   * @throws {AuditEntryPurgedError} `410`
   * @throws {AuditEntryNotFoundError} `404`
   */
  async invocation(userId: UserId, entryId: string): Promise<InvocationDetail> {
    const lookup = await this.reader.lookup(userId, entryId);
    return this.detailOf(userId, lookup, entryId, await this.purgedSince(entryId, 'entries'));
  }

  /** The same, by the pair the tool card knows — what "see in the trail" uses (S-62). */
  async invocationByToolUse(
    userId: UserId,
    sessionId: SessionId,
    toolUseId: string,
  ): Promise<InvocationDetail> {
    const lookup = await this.reader.lookupByToolUse(userId, sessionId, toolUseId);
    return this.detailOf(userId, lookup, `${sessionId.value}/${toolUseId}`, false);
  }

  /** One fact of the account, with the same `403`/`404`/`410` (S-61). */
  async event(userId: UserId, eventId: string): Promise<TimelineEvent> {
    const lookup = await this.reader.event(userId, eventId);

    if (lookup.found === 'mine') {
      return lookup.event;
    }
    if (lookup.found === 'others') {
      throw new AuditTrailForbiddenError(eventId);
    }
    if (await this.purgedSince(eventId, 'events')) {
      throw new AuditEntryPurgedError(eventId);
    }
    throw new AuditEntryNotFoundError(eventId);
  }

  /**
   * The diff of an invocation that wrote a file, from its recorded input alone (plan 14, B-28,
   * S-123) — the same `403`/`404`/`410`, and `422` for a call that changes no file.
   *
   * @throws {DiffNotApplicableError} `422`
   */
  async diff(userId: UserId, entryId: string): Promise<ToolDiff> {
    const lookup = await this.reader.lookup(userId, entryId);
    const lines = await this.linesOf(lookup, entryId, () => this.purgedSince(entryId, 'entries'));
    const invocation = invocationOf(lines, this.live);
    const source = (invocation.recorded ?? invocation.decision ?? invocation.anchor).entry;
    const tool = this.classifiers.classify(
      invocation.link.engine,
      source.toolName,
      source.input.value,
      invocation.link.workspacePath ?? '',
    );
    const kind = source.toolKind ?? tool.kind;
    const change = diffableChangeOf(tool);

    if (change === null) {
      throw new DiffNotApplicableError(kind);
    }
    return recordedDiffOf(kind, change);
  }

  /** The lines of the invocation found — or the `403`, `410` or `404` of one that was not. */
  private async linesOf(
    lookup: InvocationLookup,
    what: string,
    purged: () => Promise<boolean>,
  ): Promise<readonly InvocationLine[]> {
    if (lookup.found === 'others') {
      throw new AuditTrailForbiddenError(what);
    }
    if (lookup.found === 'none') {
      throw (await purged()) ? new AuditEntryPurgedError(what) : new AuditEntryNotFoundError(what);
    }
    return lookup.lines;
  }

  private async detailOf(
    userId: UserId,
    lookup: InvocationLookup,
    what: string,
    purged: boolean,
  ): Promise<InvocationDetail> {
    const lines = await this.linesOf(lookup, what, () => Promise.resolve(purged));
    const invocation = invocationOf(lines, this.live);
    const sessionId = invocation.anchor.entry.sessionId.value;
    const origin =
      invocation.link.workspacePath === null
        ? ((await this.reader.originsOf([sessionId])).get(sessionId) ?? null)
        : null;

    return {
      invocation: invocationView(
        invocation,
        { classifiers: this.classifiers, live: this.live },
        origin,
      ),
      steps: await Promise.all(invocation.steps.map((line) => this.stepOf(userId, line))),
      sessionLive: this.live.isLive(sessionId),
    };
  }

  private async stepOf(userId: UserId, line: InvocationLine): Promise<InvocationStep> {
    const { entry } = line;
    const verdict = verdictFields(entry.verdict);

    return {
      entryId: entry.id,
      step: entry.decision,
      at: entry.at,
      traceId: line.traceId,
      ...verdict,
      answeredByYou: entry.verdict?.resolvedBy != null,
      deviceName: await this.nameOf(userId, verdict.deviceId),
      ip: entry.origin.ip,
      outcome: entry.outcome,
    };
  }

  private async nameOf(userId: UserId, deviceId: string | null): Promise<string | null> {
    return deviceId === null ? null : this.devices.nameOf(userId, deviceId);
  }

  /** Whether the retention already reached the instant this id was minted at. */
  private async purgedSince(id: string, trail: TrailName): Promise<boolean> {
    const minted = ulidInstant(id);
    if (minted === null) {
      return false;
    }

    const cutoff = await this.reader.lastCutoff(trail);
    return cutoff !== null && minted.getTime() < cutoff.getTime();
  }
}
