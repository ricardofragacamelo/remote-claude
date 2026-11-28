import { isRecord, isSensitiveName as isSensitive, REDACTED } from '@domain/shared';

// One list of names and one marker for the logger and for the reading of the log (plan 18, B-13).
export { isSensitive, REDACTED };

/** Payloads above this are truncated — never dropped in silence. */
export const MAX_PAYLOAD_BYTES = 8_192;

/** How deep the walk goes before it stops descending. Cheap insurance against a cyclic object. */
const MAX_DEPTH = 8;

/**
 * A copy of `value` with every sensitive field replaced.
 *
 * Arrays and plain objects are walked; everything else is returned as it is.
 */
export function redact(value: unknown, depth = 0): unknown {
  if (depth >= MAX_DEPTH) {
    return REDACTED;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => redact(entry, depth + 1));
  }

  if (typeof value !== 'object' || value === null) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
      key,
      isSensitive(key) ? REDACTED : redact(entry, depth + 1),
    ]),
  );
}

/**
 * A copy of `value` with the named top-level fields replaced — for a route that keeps fields out of
 * the log that no name-based rule would catch. Anything that is not a plain object is returned as
 * it is.
 */
export function omitting(value: unknown, fields: readonly string[]): unknown {
  if (fields.length === 0 || typeof value !== 'object' || value === null || Array.isArray(value)) {
    return value;
  }

  const copy: Record<string, unknown> = { ...value };
  for (const field of fields.filter((name) => name in copy)) {
    copy[field] = REDACTED;
  }

  return copy;
}

/**
 * What a frame of a given type carries that never reaches a log, though no name gives it away: the
 * text the person handed over as the context of a prompt — the output of a terminal — goes to the agent
 * and to no line of ours (plan 08, S-204); and the entries of a conversation followed from the history
 * — the history is the user's, and its log line says how many events went and of which types, never
 * what they say (plan 22, S-72). Each is replaced by the marker, so the line still says it was there
 * and how the frame was shaped.
 */
const FRAME_CONTENT: Readonly<Record<string, { readonly list: string; readonly field: string }>> = {
  'session.prompt': { list: 'attachments', field: 'content' },
  'transcript.appended': { list: 'events', field: 'payload' },
};

/**
 * What a frame of a given type carries at the **top level** that never reaches a log, as a byte
 * count instead — the terminal's bytes, in either direction, and the scrollback a reattach hands
 * over (plan 12, D-03, D-05). A keystroke carries whatever a person typed, including a password a
 * `sudo` prompt never echoed, and the trail that proves "open, reattach, close" would be worthless
 * if its own log line were the leak — so the field itself never appears, only its size.
 * `terminal.input`/`terminal.output`/`terminal.attached` have no array to walk the way
 * {@link FRAME_CONTENT} does — the field sits directly on the payload.
 */
const FRAME_BYTE_FIELDS: Readonly<Record<string, string>> = {
  'terminal.input': 'data',
  'terminal.output': 'data',
  'terminal.attached': 'snapshot',
};

/** `value`'s length in UTF-8 bytes, or `0` for anything that is not a string. */
function byteSize(value: unknown): number {
  return typeof value === 'string' ? Buffer.byteLength(value, 'utf8') : 0;
}

/**
 * A copy of `payload` with `field` replaced by `bytes: <its length>` — the field itself never
 * survives, only its size.
 */
function withByteCount(payload: unknown, field: string): unknown {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return payload;
  }

  const { [field]: omitted, ...rest } = payload as Record<string, unknown>;
  return { ...rest, bytes: byteSize(omitted) };
}

/**
 * The frames of the backend's own log followed live (plan 18, R-02): **who reads the log does not
 * log what it read**. A batch of `diag.logs.appended` keeps its `followId`, `lastCursor` and `gap`,
 * and its lines become their count — logging them would write into the buffer the lines just served,
 * the next batch would carry them again, and the log would grow by reading itself. The follow keeps
 * its filter without the text of the search (docs/architecture/shared/03-logging.md).
 */
const FRAME_LOG_READING: Readonly<Record<string, (payload: unknown) => unknown>> = {
  'diag.logs.appended': (payload) => withCount(payload, 'entries'),
  'diag.logs.follow': (payload) => withoutSearchText(payload),
};

/** A copy of `payload` with the list `field` replaced by how many items it had. */
function withCount(payload: unknown, field: string): unknown {
  if (!isRecord(payload)) {
    return payload;
  }

  const list = payload[field];
  return { ...payload, [field]: Array.isArray(list) ? list.length : 0 };
}

/** A copy of a follow with the search text of its filter replaced — the other fields stay. */
function withoutSearchText(payload: unknown): unknown {
  if (!isRecord(payload) || !isRecord(payload['filter'])) {
    return payload;
  }

  const filter = payload['filter'];
  return 'q' in filter ? { ...payload, filter: { ...filter, q: REDACTED } } : payload;
}

/**
 * The payload of a frame of `type`, with what {@link FRAME_CONTENT} or {@link FRAME_BYTE_FIELDS}
 * keeps out of the log replaced.
 */
export function framePayloadForLog(type: string, payload: unknown): unknown {
  const byteField = FRAME_BYTE_FIELDS[type];

  if (byteField !== undefined) {
    return withByteCount(payload, byteField);
  }

  const reading = FRAME_LOG_READING[type];

  if (reading !== undefined) {
    return reading(payload);
  }

  const rule = FRAME_CONTENT[type];

  if (rule === undefined || typeof payload !== 'object' || payload === null) {
    return payload;
  }

  const items = (payload as Record<string, unknown>)[rule.list];

  if (!Array.isArray(items)) {
    return payload;
  }

  return {
    ...payload,
    [rule.list]: items.map((item: unknown) =>
      typeof item === 'object' && item !== null && rule.field in item
        ? { ...item, [rule.field]: REDACTED }
        : item,
    ),
  };
}

/** A payload and whether it had to be cut down to fit the cap. */
export interface LoggedPayload {
  readonly payload: unknown;
  readonly truncated: boolean;
}

/**
 * Redacts, then caps.
 *
 * Over the cap the payload becomes its own serialised prefix plus `truncated: true`. Omitting an
 * oversized payload in silence turns a large request into a log line that says nothing.
 */
export function forLog(value: unknown): LoggedPayload {
  const safe = redact(value);
  const serialised = JSON.stringify(safe) ?? '';

  if (Buffer.byteLength(serialised, 'utf8') <= MAX_PAYLOAD_BYTES) {
    return { payload: safe, truncated: false };
  }

  return { payload: serialised.slice(0, MAX_PAYLOAD_BYTES), truncated: true };
}
