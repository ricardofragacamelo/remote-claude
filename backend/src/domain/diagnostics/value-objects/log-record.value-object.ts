import { isRecord } from '@domain/shared';
import { isLogLevel, LOG_LEVELS } from './log-level.value-object';
import type { LogLevel } from './log-level.value-object';

/**
 * What a line of the backend's log is indexed by — what a filter reads without decoding the whole
 * line (plan 18, B-08).
 */
export interface LogHead {
  readonly level: LogLevel;
  /** ISO-8601 UTC, as the line was written. */
  readonly time: string;
  /** {@link time} in milliseconds, for the period of a filter. */
  readonly timeMs: number;
  readonly module?: string;
  readonly op?: string;
  readonly traceId?: string;
  readonly sessionId?: string;
  readonly userId?: string;
}

/**
 * One line of the backend's log, normalised (plan 18, B-08): the fields every end shares
 * (docs/architecture/shared/03-logging.md), and every other one in `fields`.
 */
export interface LogRecord extends LogHead {
  readonly service: string;
  readonly msg: string;
  readonly durationMs?: number;
  /** Every other field of the line, as written. `{}` for an `unparsed` line. */
  readonly fields: Readonly<Record<string, unknown>>;
  /** The line was over the ceiling per line and was cut, never dropped. */
  readonly truncated: boolean;
  /** The line was not JSON: kept as text in `msg`. */
  readonly unparsed: boolean;
}

/** The fields a line is normalised into; anything else goes to `fields`. */
const KNOWN = new Set([
  'level',
  'time',
  'service',
  'module',
  'op',
  'msg',
  'traceId',
  'sessionId',
  'userId',
  'durationMs',
]);

/** The level a line carries when it does not say one this build knows. */
const FALLBACK_LEVEL: LogLevel = 'info';

/** The service of a line that does not say — the only one whose log is read back. */
const FALLBACK_SERVICE = 'backend';

/**
 * Reads one line as the logger wrote it.
 *
 * Never throws: it sits on the path of every line the backend writes, and a line that is not JSON —
 * whatever wrote garbage into the destination — is kept as text, marked `unparsed` (S-13).
 *
 * @param receivedAt when the line arrived — the time of a line that does not say its own
 */
export function readLogLine(text: string, receivedAt: Date): LogRecord {
  const parsed = parseJson(text);

  return isRecord(parsed) ? normalised(parsed, receivedAt) : unparsed(text, receivedAt);
}

/** The head of a record — what the buffer keeps beside the line to filter it without decoding. */
export function headOf(record: LogRecord): LogHead {
  return {
    level: record.level,
    time: record.time,
    timeMs: record.timeMs,
    ...optional('module', record.module),
    ...optional('op', record.op),
    ...optional('traceId', record.traceId),
    ...optional('sessionId', record.sessionId),
    ...optional('userId', record.userId),
  };
}

/**
 * Whether a line is the echo of the live follow itself — what the follower and the gateway wrote
 * about a batch they sent (plan 18, R-02). Sent back to a follow, every batch would cause the next
 * one, for ever; the page still shows them.
 */
export function isFollowEcho(record: LogRecord): boolean {
  if (record.op === 'diag.logs.follow') {
    return true;
  }

  const type = record.fields['type'];
  return record.op === 'ws.outbound' && typeof type === 'string' && type.startsWith('diag.logs.');
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function normalised(line: Readonly<Record<string, unknown>>, receivedAt: Date): LogRecord {
  const time = timeOf(line['time'], receivedAt);
  const fields = Object.fromEntries(Object.entries(line).filter(([key]) => !KNOWN.has(key)));

  return {
    level: levelOf(line['level']),
    time: time.toISOString(),
    timeMs: time.getTime(),
    service: textOf(line['service']) ?? FALLBACK_SERVICE,
    msg: textOf(line['msg']) ?? '',
    ...optional('module', textOf(line['module'])),
    ...optional('op', textOf(line['op'])),
    ...optional('traceId', textOf(line['traceId'])),
    ...optional('sessionId', textOf(line['sessionId'])),
    ...optional('userId', textOf(line['userId'])),
    ...optional('durationMs', durationOf(line['durationMs'])),
    fields,
    truncated: false,
    unparsed: false,
  };
}

function unparsed(text: string, receivedAt: Date): LogRecord {
  return {
    level: FALLBACK_LEVEL,
    time: receivedAt.toISOString(),
    timeMs: receivedAt.getTime(),
    service: FALLBACK_SERVICE,
    msg: text.trimEnd(),
    fields: {},
    truncated: false,
    unparsed: true,
  };
}

/** A level as a label, or as the number `pino` uses when no formatter turned it into one. */
function levelOf(value: unknown): LogLevel {
  if (isLogLevel(value)) {
    return value;
  }

  const byNumber = typeof value === 'number' ? LOG_LEVELS[value / 10 - 1] : undefined;
  return byNumber ?? FALLBACK_LEVEL;
}

function timeOf(value: unknown, fallback: Date): Date {
  const time = typeof value === 'string' || typeof value === 'number' ? new Date(value) : fallback;
  return Number.isNaN(time.getTime()) ? fallback : time;
}

function textOf(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function durationOf(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined;
}

/** `{ [key]: value }`, or nothing when there is no value — so no field is ever an explicit `undefined`. */
function optional<K extends string, V>(key: K, value: V | undefined): { readonly [P in K]?: V } {
  return (value === undefined ? {} : { [key]: value }) as { readonly [P in K]?: V };
}
