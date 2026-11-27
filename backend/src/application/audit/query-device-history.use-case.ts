import type { UserId } from '@domain/auth';
import type { AuditEventReader, AuditEventRecord } from './ports/audit-event.reader';
import type { DisclosedAuditPage, QueryAuditTrailUseCase } from './query-audit-trail.use-case';

/**
 * The most facts about one device a history carries — the newest of them. A device has few (it is
 * registered, approved, renamed now and then, tested, revoked), so in practice this is all of them;
 * the ceiling only keeps one answer bounded however long a phone has been tested every half minute.
 */
export const DEVICE_HISTORY_EVENT_LIMIT = 1_000;

/**
 * One visible device of a user, by id — `auth`'s question, handed in by the composition as a
 * function rather than imported: `auth` already writes to `audit`, and an import back would be a
 * cycle.
 *
 * @throws {import('@domain/auth').DeviceNotFoundError} no visible device of this user with that id
 */
export type FindOwnDevice = (userId: UserId, deviceId: string) => Promise<{ readonly id: string }>;

/** Which device, whose, and which page of its answers. */
export interface DeviceHistoryRequest {
  readonly userId: UserId;
  readonly deviceId: string;

  /** Keyset cursor over the answers' `seq`; `null` is the newest. */
  readonly before: number | null;
  readonly limit: number;
}

/** What the trail knows about one device: its facts, oldest first, and a page of its answers. */
export interface DeviceHistory {
  readonly events: readonly AuditEventRecord[];
  readonly answers: DisclosedAuditPage;
}

/**
 * "What did this phone do?" — the question asked before revoking it (plan 17, D-08).
 *
 * Two lists, both read through the trail's read ports, which only this query module is given —
 * `audit` stays write-only to every module that writes it:
 *
 * - **the facts about the device** (`device.*` with the device as subject — registered, approved,
 *   renamed, tested, revoked), complete and oldest first: they read as its life;
 * - **the answers given from it**, newest first, one page at a time by keyset over `seq`, like the
 *   trail — a write landing while somebody pages enters above the window already read (S-62). An
 *   answer from before the trail recorded the device is attributed to none (R-08, S-63).
 *
 * The device must be the caller's and visible — somebody else's, or a pending one the sweep has
 * removed, is `404` (S-64, S-66). The facts of a removed one stay in the trail; plan 14 shows them.
 */
export class QueryDeviceHistoryUseCase {
  constructor(
    private readonly findDevice: FindOwnDevice,
    private readonly events: AuditEventReader,
    private readonly trail: QueryAuditTrailUseCase,
  ) {}

  /** @throws {import('@domain/auth').DeviceNotFoundError} no visible device of this user with that id */
  async execute(request: DeviceHistoryRequest): Promise<DeviceHistory> {
    const device = await this.findDevice(request.userId, request.deviceId);

    const [facts, answers] = await Promise.all([
      this.events.page({
        userId: request.userId,
        kindPrefix: 'device.',
        subjectId: device.id,
        before: null,
        limit: DEVICE_HISTORY_EVENT_LIMIT,
      }),
      this.trail.execute({
        userId: request.userId,
        sessionId: null,
        toolName: null,
        decision: null,
        from: null,
        to: null,
        resolvedByDeviceId: device.id,
        before: request.before,
        limit: request.limit,
      }),
    ]);

    return { events: [...facts.records].reverse(), answers };
  }
}
