/** What replaces a value that must never reach a log, nor leave the machine through one. */
export const REDACTED = '[REDACTED]';

/**
 * Field names that never reach a log, matched as a substring, case-insensitively, at any depth.
 *
 * The list lives here and not in the judgement of whoever writes a log line: a rule that depends on
 * someone remembering it is a rule that leaks the first time someone is in a hurry. It is read twice
 * — by the logger on the way out to stdout, and by the reading of the log on the way out to a screen
 * (plan 18, B-13) — and one list is what keeps the two from drifting.
 * See docs/architecture/shared/03-logging.md#redação-o-que-nunca-vai-para-o-log.
 */
const SENSITIVE = [
  'authorization',
  'cookie',
  'credential',
  'password',
  'secret',
  'token',
  'apikey',
  'api_key',
  'code_verifier',
  'codeverifier',
];

/** Whether a field name is one that never gets logged. */
export function isSensitiveName(name: string): boolean {
  const lowered = name.toLowerCase();
  return SENSITIVE.some((needle) => lowered.includes(needle));
}
