/**
 * What a check of the health of the installation found wrong, and how the client says it (plan 18,
 * B-06).
 *
 * A reason is **not** an HTTP status: `GET /diagnostics/health` answers `200` whenever the reading
 * worked, and a reason is the content of one item of the report — the same way the doctor of the
 * development environment says a name, a state, a detail and how to fix it. Each one carries the key
 * of what it means and, when there is something to do, the key of what to do, both translated by the
 * client (docs/architecture/shared/04-errors-and-http.md#motivos-de-check).
 *
 * The two of an engine are neutral — the core reads them from the engine port's `describe()`, with
 * the engine in `params.engine` — and carry no `fixKey` here: how to install or sign in to one agent
 * is text of that engine's extension, which hands it with the item (D-17).
 */
export interface HealthReasonText {
  readonly messageKey: string;
  readonly fixKey?: string;
}

export const HEALTH_REASONS = {
  HEALTH_CHECK_TIMEOUT: {
    messageKey: 'diagnostics.reason.checkTimeout',
    fixKey: 'diagnostics.fix.checkTimeout',
  },
  HEALTH_CHECK_CRASHED: {
    messageKey: 'diagnostics.reason.checkCrashed',
    fixKey: 'diagnostics.fix.checkCrashed',
  },
  HEALTH_DATABASE_UNREACHABLE: {
    messageKey: 'diagnostics.reason.databaseUnreachable',
    fixKey: 'diagnostics.fix.databaseUnreachable',
  },
  HEALTH_MIGRATIONS_PENDING: {
    messageKey: 'diagnostics.reason.migrationsPending',
    fixKey: 'diagnostics.fix.migrationsPending',
  },
  HEALTH_MIGRATIONS_AHEAD: {
    messageKey: 'diagnostics.reason.migrationsAhead',
    fixKey: 'diagnostics.fix.migrationsAhead',
  },
  HEALTH_ALLOWLIST_INVALID: {
    messageKey: 'diagnostics.reason.allowlistInvalid',
    fixKey: 'diagnostics.fix.allowlistInvalid',
  },
  HEALTH_ALLOWLIST_ROOT_MISSING: {
    messageKey: 'diagnostics.reason.allowlistRootMissing',
    fixKey: 'diagnostics.fix.allowlistRootMissing',
  },
  HEALTH_SESSIONS_AT_LIMIT: {
    messageKey: 'diagnostics.reason.sessionsAtLimit',
    fixKey: 'diagnostics.fix.sessionsAtLimit',
  },
  HEALTH_PUSH_UNCONFIGURED: {
    messageKey: 'diagnostics.reason.pushUnconfigured',
    fixKey: 'diagnostics.fix.pushUnconfigured',
  },
  HEALTH_MAIL_PASSWORD_UNREADABLE: {
    messageKey: 'diagnostics.reason.mailPasswordUnreadable',
    fixKey: 'diagnostics.fix.mailPasswordUnreadable',
  },
  HEALTH_IDENTITY_UNREACHABLE: {
    messageKey: 'diagnostics.reason.identityUnreachable',
    fixKey: 'diagnostics.fix.identityUnreachable',
  },
  HEALTH_LOG_BUFFER_EVICTING: {
    messageKey: 'diagnostics.reason.logBufferEvicting',
    fixKey: 'diagnostics.fix.logBufferEvicting',
  },
  HEALTH_DISK_LOW: {
    messageKey: 'diagnostics.reason.diskLow',
    fixKey: 'diagnostics.fix.diskLow',
  },
  HEALTH_LOG_LEVEL_ELEVATED: {
    messageKey: 'diagnostics.reason.logLevelElevated',
    fixKey: 'diagnostics.fix.logLevelElevated',
  },
  HEALTH_AGENT_NOT_INSTALLED: {
    messageKey: 'diagnostics.reason.agentNotInstalled',
  },
  HEALTH_AGENT_NOT_AUTHENTICATED: {
    messageKey: 'diagnostics.reason.agentNotAuthenticated',
  },
} as const satisfies Readonly<Record<string, HealthReasonText>>;

/** A reason of the catalogue. Anything else is a check that forgot to declare its own. */
export type HealthReason = keyof typeof HEALTH_REASONS;

/** The reasons whose "what to do" is an engine extension's, never the core's. */
export const ENGINE_HEALTH_REASONS = [
  'HEALTH_AGENT_NOT_INSTALLED',
  'HEALTH_AGENT_NOT_AUTHENTICATED',
] as const satisfies readonly HealthReason[];

/** One of the reasons an engine extension says what to do about. */
export type EngineHealthReason = (typeof ENGINE_HEALTH_REASONS)[number];

/** Whether `value` is a reason this build knows. Used where a check hands one back. */
export function isHealthReason(value: string): value is HealthReason {
  return Object.hasOwn(HEALTH_REASONS, value);
}

/** What the client is told about `reason`. */
export function healthReasonText(reason: HealthReason): HealthReasonText {
  return HEALTH_REASONS[reason];
}
