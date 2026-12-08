/**
 * The logs of a run (plan 33, D-29; plan 34 writes them): named `check-<batch>-<visit>` and alike —
 * a name safe in a path and in a zip —, kept compressed, and cut at a ceiling keeping the start and
 * the end, with a mark where the middle was.
 */

/** The name a log of a run takes: letters, digits, `-` and `_`, starting with a letter or a digit. */
const RUN_LOG_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

/** Whether [name] is one a log of a run can have. */
export function isRunLogName(name: string): boolean {
  return RUN_LOG_NAME.test(name);
}

/** The line that stands where the middle of a log was cut — data of the log, not a sentence of a screen. */
export function truncationMark(omitted: number): string {
  return `\n[remote-claude: ${String(omitted)} bytes omitted]\n`;
}

/** A log, as it is kept: its bytes and whether they were cut. */
export interface KeptLog {
  readonly bytes: Uint8Array;
  readonly truncated: boolean;
}

/**
 * [bytes] within [limit]: as they are when they fit; otherwise the start and the end, half each, with
 * the mark between them — a run's log is read from its start (the command) and its end (the verdict).
 */
export function truncateLog(bytes: Uint8Array, limit: number): KeptLog {
  if (bytes.byteLength <= limit) {
    return { bytes, truncated: false };
  }
  const probe = new TextEncoder().encode(truncationMark(bytes.byteLength));
  const room = Math.max(0, limit - probe.byteLength);
  const head = Math.ceil(room / 2);
  const tail = room - head;
  const omitted = bytes.byteLength - head - tail;
  const mark = new TextEncoder().encode(truncationMark(omitted));
  const kept = new Uint8Array(head + mark.byteLength + tail);
  kept.set(bytes.subarray(0, head), 0);
  kept.set(mark, head);
  kept.set(bytes.subarray(bytes.byteLength - tail), head + mark.byteLength);
  return { bytes: kept, truncated: true };
}
