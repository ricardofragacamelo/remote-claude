import type { LogRecord } from '../value-objects/log-record.value-object';

/** A line as the buffer keeps it: the text, its size, and whether it had to be cut. */
export interface FittedLine {
  readonly text: string;
  readonly bytes: number;
  readonly truncated: boolean;
}

/** The share of the ceiling the message of a cut line may take; the cut rest of the line gets the others. */
const MESSAGE_SHARE = 4;

/** How many times the cut is tightened when escaping made it grow past the ceiling. */
const TIGHTENINGS = 4;

/**
 * A line fitted under the ceiling per line (plan 18, D-10): as it is when it fits; cut, and saying
 * so, when it does not — never dropped in silence (S-19).
 *
 * A cut line stays a line of JSON: its head — level, time, module, `op`, the ids — and the start of
 * its message, with what is left of the room carrying the start of the original line in
 * `fields.cut`. A filter still finds it, and the screen still says what it was.
 */
export function fitLogLine(text: string, record: LogRecord, maxBytes: number): FittedLine {
  const bytes = Buffer.byteLength(text, 'utf8');

  if (bytes <= maxBytes) {
    return { text, bytes, truncated: false };
  }

  const cut = record.unparsed ? cutText(text, maxBytes) : cutRecord(text, record, maxBytes);
  return { text: cut, bytes: Buffer.byteLength(cut, 'utf8'), truncated: true };
}

/** The first `maxBytes` bytes of `text` — a character split in two is replaced, never kept broken. */
function cutText(text: string, maxBytes: number): string {
  return Buffer.from(text, 'utf8').subarray(0, Math.max(0, maxBytes)).toString('utf8');
}

function cutRecord(text: string, record: LogRecord, maxBytes: number): string {
  const head = {
    level: record.level,
    time: record.time,
    service: record.service,
    ...pick(record),
    msg: cutText(record.msg, Math.floor(maxBytes / MESSAGE_SHARE)),
  };
  const room = maxBytes - Buffer.byteLength(JSON.stringify({ ...head, cut: '' }), 'utf8');
  let budget = room;
  let line = JSON.stringify({ ...head, cut: cutText(text, budget) });

  // Escaping grows the cut — every quote of the original line is two characters inside a string.
  for (let attempt = 0; attempt < TIGHTENINGS && Buffer.byteLength(line, 'utf8') > maxBytes;) {
    attempt += 1;
    budget -= Buffer.byteLength(line, 'utf8') - maxBytes;
    line = JSON.stringify({ ...head, cut: cutText(text, budget) });
  }

  return line;
}

/** The optional fields of the head of a record that it has. */
function pick(record: LogRecord): Readonly<Record<string, unknown>> {
  const { module, op, traceId, sessionId, userId, durationMs } = record;

  return Object.fromEntries(
    Object.entries({ module, op, traceId, sessionId, userId, durationMs }).filter(
      ([, value]) => value !== undefined,
    ),
  );
}
