/**
 * The levels of the backend's log, lowest first — the same six on every end
 * (docs/architecture/shared/03-logging.md#níveis--quando-usar-cada-um).
 */
export const LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const;

/** One level of the log. */
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Whether `value` names a level. */
export function isLogLevel(value: unknown): value is LogLevel {
  return typeof value === 'string' && (LOG_LEVELS as readonly string[]).includes(value);
}

/** Where a level sits in the order — `trace` is 0, `fatal` 5. */
export function levelRank(level: LogLevel): number {
  return LOG_LEVELS.indexOf(level);
}

/**
 * Whether a line of `level` is one the reserve keeps (plan 18, D-10): `warn`, `error` and `fatal` —
 * the lines a flood of `debug` must never push out.
 */
export function isReserved(level: LogLevel): boolean {
  return levelRank(level) >= levelRank('warn');
}
