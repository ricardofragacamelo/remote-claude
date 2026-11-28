import type { LogLevel } from './logs-search';

/** The name of each level, translated — named in full so the i18n check sees each one. */
export const LEVEL_KEYS: Readonly<Record<LogLevel, string>> = {
  trace: 'diagnostics.logLevel.trace',
  debug: 'diagnostics.logLevel.debug',
  info: 'diagnostics.logLevel.info',
  warn: 'diagnostics.logLevel.warn',
  error: 'diagnostics.logLevel.error',
  fatal: 'diagnostics.logLevel.fatal',
};

/** The role of each level in the theme — a token, never a colour (web/03). */
export const LEVEL_TONE: Readonly<Record<LogLevel, string>> = {
  trace: 'text-muted-foreground',
  debug: 'text-muted-foreground',
  info: 'text-foreground',
  warn: 'text-warning',
  error: 'text-destructive',
  fatal: 'bg-destructive text-destructive-foreground',
};
