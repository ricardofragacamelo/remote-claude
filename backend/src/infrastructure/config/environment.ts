import { resolve } from 'node:path';
import { z } from 'zod';

import type { RunImportLimits } from '@application/workflow';

import { ConfigurationError, parseEnvironment } from '@remote-claude/config';
import { AUDIT_RETENTION_FLOOR_DAYS } from '@domain/audit';
import { PERMISSION_MODES, canonicalPermissionMode } from '@domain/session';
import type { PermissionMode } from '@domain/session';
import { parseDuration } from '@domain/workflow';
import type { WorkflowCeilings, WorkflowImportLimits } from '@domain/workflow';
import type { FileLimits, HistoryLimits, TransferLimits, WatchSettings } from '@application/files';
import type { AttachmentLimits, ComposerLimits } from '@application/session';
import type { FollowSettings } from '@application/transcript';
import type { EngineSettingsDeclaration } from './installation-settings/catalog';
import { checkMail, mailConfigOf, mailVariables } from './mail-environment';
import type { MailConfig } from './mail-environment';

/**
 * Every variable the backend reads, with what it is for.
 *
 * There is no default anywhere in this schema on purpose: a missing or malformed variable stops
 * the process, with a message naming the variable and what was expected. A backend that starts
 * with a silent fallback is a backend that fails in production for a reason nobody can see —
 * docs/architecture/shared/07-repository-layout.md#configuração-e-segredo.
 */
const port = z.coerce.number().int().min(1).max(65_535);

/**
 * The longest any persisted permission rule may live, whatever the environment says.
 *
 * A ceiling that an environment variable could raise without bound would not be a ceiling: set to
 * a century, every rule is a permanent grant. The variable picks a number **under** this one, and a
 * number above it stops the boot ([D-02](../../../../docs/plans/03-rules-and-audit/decisions.md)).
 */
export const RULE_LIFETIME_CEILING_MS = 365 * 24 * 60 * 60 * 1000;

const ruleLifetime = z.coerce.number().int().positive().max(RULE_LIFETIME_CEILING_MS);

/**
 * The longest a persisted `deny` rule may live — its own ceiling, five times the `allow` one.
 *
 * A forgotten `deny` recuses something the owner would allow today; it never exposes anything, so
 * it earns a longer leash than `allow` rather than the same one
 * ([15 · D-04](../../../../docs/plans/15-rules-management/decisions.md#d-04--deny-sem-validade)).
 */
export const RULE_DENY_LIFETIME_CEILING_MS = 5 * RULE_LIFETIME_CEILING_MS;

const ruleDenyLifetime = z.coerce.number().int().positive().max(RULE_DENY_LIFETIME_CEILING_MS);

/**
 * The longest the window to undo a revocation with no second step may be set to.
 *
 * An hour: long enough to notice a mistake made a moment ago, short enough that "undo" never
 * drifts into "a second way to grant" ([15 · D-11](../../../../docs/plans/15-rules-management/decisions.md#d-11--desfazer-a-revogação)).
 */
export const RULE_RESTORE_WINDOW_CEILING_MS = 60 * 60 * 1000;

const ruleRestoreWindow = z.coerce.number().int().positive().max(RULE_RESTORE_WINDOW_CEILING_MS);

/**
 * The shortest interval the purge job may run at.
 *
 * A minute: the cadence is not what keeps the floor — the trigger is — and a job configured to run
 * every few milliseconds would be a job that holds a connection for ever.
 */
export const AUDIT_PURGE_MIN_INTERVAL_MS = 60_000;

/**
 * `off`, or how often the purge job runs.
 *
 * Switching the job off is the literal word and nothing else. `0`, an empty value or a missing
 * variable stop the boot: the retention promise may be switched off by configuration, never by a
 * number typed wrong ([D-22](../../../../docs/plans/03-rules-and-audit/decisions.md)).
 */
const purgeInterval = z.union([
  z.literal('off'),
  z.coerce.number().int().min(AUDIT_PURGE_MIN_INTERVAL_MS),
]);

/**
 * The shortest idle TTL a session may be given.
 *
 * A second, and only so a suite can watch one expire: the number the product runs with is thirty
 * minutes (D-02). Zero would close every session between two turns.
 */
export const SESSION_IDLE_TTL_FLOOR_MS = 1_000;

/**
 * `off`, or how long a session may sit idle before the reaper closes it.
 *
 * Switching it off is the literal word, like the purge job's: a session then only ends when
 * somebody closes it or the backend shuts down — nothing ever reclaims the subprocess on its own.
 * A background command still running when the agent's own turn has already ended (a long
 * `pnpm verify:full`, say) does not count as activity, which is exactly the case the switch exists
 * for (D-02).
 */
const sessionIdleTtl = z.union([
  z.literal('off'),
  z.coerce.number().int().min(SESSION_IDLE_TTL_FLOOR_MS),
]);

/**
 * `off`, or where the process writes its pid.
 *
 * The development stack turns it on so `pnpm allowlist` can find the running backend and send it
 * `SIGHUP` (06 · D-15). Off is the literal word, like the purge job's: a missing variable still
 * stops the boot.
 */
const pidFile = z.union([z.literal('off'), z.string().min(1)]);

/**
 * The other origins the realm of `OIDC_ISSUER` is reached through, whose tokens are accepted too
 * (ADR-021): comma-separated issuers, each an `http(s)` URL. Empty is "none", which is exactly the
 * single issuer of before — and still a value someone wrote, not a variable left out.
 */
const additionalIssuers = z
  .string()
  .transform((value) => (value.trim() === '' ? [] : value.split(',').map((entry) => entry.trim())))
  .pipe(z.array(z.url({ protocol: /^https?$/ })));

/**
 * The reverse proxies whose `X-Forwarded-For` is believed (plan 14, D-06): comma-separated IP
 * addresses, compared exactly. Empty is "none" — the address recorded is the TCP peer's, always.
 */
const trustedProxies = z
  .string()
  .default('')
  .transform((value) => (value.trim() === '' ? [] : value.split(',').map((entry) => entry.trim())))
  .pipe(z.array(z.union([z.ipv4(), z.ipv6()])));

/** One reminder step of `RC_DECISION_REMINDERS`: a number and a unit — `30m`, `2h`, `1d`. */
const REMINDER_STEP = /^(\d{1,4})([smhd])$/;

/** Milliseconds in each unit a reminder step may be written in. */
const REMINDER_UNIT_MS: Readonly<Record<string, number>> = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/** The latest a reminder may come after a decision opened: a week. */
export const DECISION_REMINDER_CEILING_MS = 7 * 86_400_000;

/**
 * The reminders of a decision that waits, blocks something and nobody has seen (plan 31, D-10):
 * comma-separated steps after it opened, each a number and a unit (`s`, `m`, `h`, `d`), strictly
 * increasing, none past a week. Empty is "no reminders"; absent is the default, `30m,2h,8h`.
 */
const decisionReminders = z
  .string()
  .default('30m,2h,8h')
  .transform((value, context) => {
    const steps = value.trim() === '' ? [] : value.split(',').map((entry) => entry.trim());

    const ms = steps.map((step) => {
      const match = REMINDER_STEP.exec(step);
      return match === null
        ? Number.NaN
        : Number(match[1]) * (REMINDER_UNIT_MS[match[2] ?? ''] ?? 0);
    });
    const valid = ms.every(
      (step, index) =>
        Number.isFinite(step) &&
        step > 0 &&
        step <= DECISION_REMINDER_CEILING_MS &&
        (index === 0 || step > (ms[index - 1] ?? 0)),
    );
    if (!valid) {
      context.addIssue({
        code: 'custom',
        message: 'steps like 30m,2h,8h — increasing, each at most 7d',
      });
      return z.NEVER;
    }
    return ms;
  });

/**
 * How often the deadlines and the reminders of the box are looked at (plan 31, B-11, D-37): a whole
 * number of milliseconds, at least one second, or `off`. Absent is the default, a minute. `off` is for
 * a second backend over the same database — the e2e's limits stack —, where a pass that closed a
 * decision would announce it on a bus no screen of the first backend follows.
 */
const decisionTick = z
  .union([z.literal('off'), z.coerce.number().int().min(1_000)])
  .default(60_000)
  .transform((value) => (value === 'off' ? null : value));

/** The most iterations of a `repeat` (proposal §6.9): plan 34's ceiling, fixed until it arrives. */
const WORKFLOW_MAX_ITERATIONS = 50;

/** A readable duration of a workflow ceiling (`48h`, `24h`, `90m`), as milliseconds. */
function workflowDuration(fallback: string) {
  return z.string().default(fallback).transform(durationIn);
}

/** The duration a variable says — an issue of [context] when it says none. */
function durationIn(value: string, context: z.RefinementCtx): number {
  const ms = parseDuration(value.trim());
  if (ms === null) {
    context.addIssue({ code: 'custom', message: 'must be a duration like 48h, 90m or 30s' });
    return z.NEVER;
  }
  return ms;
}

/** The longest a run may take (plan 32, D-84): a duration, or empty — no ceiling. */
const workflowTimeoutCeiling = z
  .string()
  .default('')
  .transform((value, context) => (value.trim() === '' ? null : durationIn(value, context)));

/**
 * How long a question of a run waits when the installation sets no ceiling of time (plan 34, D-25):
 * past the longest `holdFor` a step may ask for — six times a day —, so the run parks before it.
 */
const WORKFLOW_REQUEST_WAIT_MS = 7 * 86_400_000;

/** How long a question of a run waits: the ceiling of a run, when there is one. */
function workflowRequestWait(ceilingMs: number | null): number {
  return ceilingMs ?? WORKFLOW_REQUEST_WAIT_MS;
}

/**
 * The ceiling of cost of one run of a workflow (plan 32, D-22), in US$ — empty is no ceiling: an
 * installation that sets none lets each workflow say its own.
 */
const workflowCostCeiling = z
  .string()
  .default('')
  .transform((value, context) => {
    if (value.trim() === '') {
      return null;
    }
    const usd = Number(value);
    if (!Number.isFinite(usd) || usd <= 0) {
      context.addIssue({ code: 'custom', message: 'must be a positive number of US$, or empty' });
      return z.NEVER;
    }
    return usd;
  });

/** Whether no issuer is listed twice — with or without its trailing slash, it is the same one. */
function distinctIssuers(issuers: readonly string[]): boolean {
  return new Set(issuers.map((issuer) => issuer.replace(/\/$/, ''))).size === issuers.length;
}

/**
 * The largest an attachment of a prompt may be configured to: what the Messages API takes of one
 * image. Above it, the model refuses what the backend would have held (plan 08, D-02).
 */
export const ATTACHMENT_BYTES_CEILING = 5 * 1024 * 1024;

/** A day, in milliseconds — what the device thresholds are counted in. */
const DAY_MS = 24 * 60 * 60 * 1_000;

/** What a `/files` request carries beside a file's contents — the folder, the path, the flags. */
const REQUEST_ENVELOPE_BYTES = 64 * 1024;

/**
 * The shortest window an installation may require a human to have authenticated within, to open
 * or reattach a terminal (plan 12, D-02).
 *
 * A minute: short enough that the window is never mistaken for "stays logged in", long enough that
 * opening a second terminal right after the first does not force a second login.
 */
export const TERMINAL_STEP_UP_WINDOW_FLOOR_MS = 60_000;

/**
 * The longest that window may be — the access token's own lifetime (D-02): past it, "recently
 * authenticated" would outlive the credential that proved it, which defeats the point of asking.
 */
export const TERMINAL_STEP_UP_WINDOW_CEILING_MS = 15 * 60 * 1_000;

const terminalStepUpWindow = z.coerce
  .number()
  .int()
  .min(TERMINAL_STEP_UP_WINDOW_FLOOR_MS)
  .max(TERMINAL_STEP_UP_WINDOW_CEILING_MS);

/**
 * The window a login has to be within for a device to be approved (plan 17, D-12) — the terminal's
 * floor and ceiling, for the terminal's reasons: shorter than a minute is a login per click, longer
 * than the access token's own life outlives the credential that proved it.
 */
export const DEVICE_APPROVAL_STEP_UP_WINDOW_FLOOR_MS = TERMINAL_STEP_UP_WINDOW_FLOOR_MS;
export const DEVICE_APPROVAL_STEP_UP_WINDOW_CEILING_MS = TERMINAL_STEP_UP_WINDOW_CEILING_MS;

/** The window when the variable is absent: five minutes, the terminal's own default. */
export const DEVICE_APPROVAL_STEP_UP_WINDOW_DEFAULT_MS = 5 * 60 * 1_000;

/** An empty value reads as an absent one — `.env.example` may list a variable with nothing after `=`. */
const absentWhenEmpty = (value: unknown): unknown => (value === '' ? undefined : value);

const deviceApprovalStepUpWindow = z.preprocess(
  absentWhenEmpty,
  z.coerce
    .number()
    .int()
    .min(DEVICE_APPROVAL_STEP_UP_WINDOW_FLOOR_MS)
    .max(DEVICE_APPROVAL_STEP_UP_WINDOW_CEILING_MS)
    .optional(),
);

/** How many days without access flag an approved device as inactive, when the variable is absent (D-09). */
export const DEVICE_INACTIVE_AFTER_DEFAULT_DAYS = 30;

/** A year: past it "inactive" says nothing a person could act on. */
export const DEVICE_INACTIVE_AFTER_CEILING_DAYS = 365;

const deviceInactiveAfterDays = z.preprocess(
  absentWhenEmpty,
  z.coerce.number().int().min(1).max(DEVICE_INACTIVE_AFTER_CEILING_DAYS).optional(),
);

/**
 * The fewest days without access the automatic revocation may be set to (plan 17, D-09) — the same
 * discipline as the trail's retention floor: below a week it would take out the phone somebody left
 * at home for a few days, and a floor a variable can lower is not a floor.
 */
export const DEVICE_INACTIVE_REVOKE_FLOOR_DAYS = 7;

/**
 * Absent — or empty — is "never": revoking a phone on its own is switched on by configuration, and
 * off unless somebody wrote a number (D-09).
 */
const deviceInactiveRevokeDays = z.preprocess(
  absentWhenEmpty,
  z.coerce.number().int().min(DEVICE_INACTIVE_REVOKE_FLOOR_DAYS).max(36_500).optional(),
);

/**
 * The operators of the installation (plan 18, D-02): `sub`s separated by commas. Absent or empty is
 * nobody — the default, failing closed. An empty entry between two commas, or a space inside a `sub`,
 * stops the boot: a list somebody got wrong never reads as "everybody", nor as a guess.
 */
const operatorSubjects = z.preprocess(
  absentWhenEmpty,
  z
    .string()
    .refine((value) => value.split(',').every((subject) => /^[^\s,]+$/.test(subject)), {
      message: 'must be subjects separated by commas, with no empty entry and no space inside one',
    })
    .optional(),
);

/** The buffer of the backend's log, when the variable is absent: 32 MB (plan 18, D-10). */
export const LOG_BUFFER_DEFAULT_BYTES = 32 * 1024 * 1024;

/** A gigabyte: past it the buffer is a memory problem of its own, not a window on the log. */
export const LOG_BUFFER_CEILING_BYTES = 1024 * 1024 * 1024;

/** `0` switches the buffer off; anything else is its ceiling in bytes. */
/** How many days the usage of each turn is kept when `RC_USAGE_RETENTION_DAYS` says nothing (D-07). */
export const USAGE_RETENTION_DEFAULT_DAYS = 90;

const usageRetentionDays = z.preprocess(
  absentWhenEmpty,
  z.coerce.number().int().min(1).max(36_500).default(USAGE_RETENTION_DEFAULT_DAYS),
);

const logBufferBytes = z.preprocess(
  absentWhenEmpty,
  z.coerce.number().int().min(0).max(LOG_BUFFER_CEILING_BYTES).optional(),
);

/**
 * How long the backend may log above `LOG_LEVEL` before its health says so, when absent (plan 18,
 * D-06, R-05) — an hour; at most a week, past which the warning stops meaning anything.
 */
export const LOG_LEVEL_ELEVATED_WARN_DEFAULT_MINUTES = 60;

const logLevelElevatedWarnMinutes = z.preprocess(
  absentWhenEmpty,
  z.coerce.number().int().min(1).max(10_080).optional(),
);

/** Live follows of the log per connection, and over the server, when absent (plan 18, D-27). */
export const LOG_FOLLOW_DEFAULT_PER_CONNECTION = 2;
export const LOG_FOLLOW_DEFAULT_MAX = 8;

const logFollowCeiling = (ceiling: number) =>
  z.preprocess(absentWhenEmpty, z.coerce.number().int().min(1).max(ceiling).optional());

/**
 * The most terminals any one user may have open at once.
 *
 * Floor of 1: a terminal enabled for nobody to use is the `terminal:` section of the allowlist
 * being empty, not this number being zero. Ceiling of 20 is a sanity bound, not a measurement — the
 * proposed default of 5 (D-06) is confirmed against the headless terminal's own memory cost before
 * B-11 closes; this ceiling only stops an installation from being configured with a number nobody
 * could reach on purpose.
 */
export const TERMINAL_MAX_PER_USER_CEILING = 20;

/** Installation-wide ceiling on the same number, for the same reason. */
export const TERMINAL_MAX_CONCURRENT_CEILING = 200;

const terminalMaxPerUser = z.coerce.number().int().min(1).max(TERMINAL_MAX_PER_USER_CEILING);
const terminalMaxConcurrent = z.coerce.number().int().min(1).max(TERMINAL_MAX_CONCURRENT_CEILING);

/** Floor of `RC_TERMINAL_SCROLLBACK_LINES` — below it a reattach is barely a reconnect at all. */
export const TERMINAL_SCROLLBACK_LINES_FLOOR = 100;

/**
 * Ceiling of `RC_TERMINAL_SCROLLBACK_LINES` (D-07) — past it the headless mirror of every open
 * terminal is a memory line item worth its own conversation with whoever runs the installation.
 */
export const TERMINAL_SCROLLBACK_LINES_CEILING = 10_000;

const terminalScrollbackLines = z.coerce
  .number()
  .int()
  .min(TERMINAL_SCROLLBACK_LINES_FLOOR)
  .max(TERMINAL_SCROLLBACK_LINES_CEILING);

/**
 * Floor of `RC_TERMINAL_IDLE_TTL_MS` (D-06) — a minute. Short enough to exercise in a test without
 * waiting for it; an installation that wants something shorter in practice is choosing to reap a
 * terminal somebody is plausibly still reading, which this floor does not forbid outright but does
 * not need to make easy either.
 */
export const TERMINAL_IDLE_TTL_FLOOR_MS = 60_000;

/**
 * Ceiling of `RC_TERMINAL_IDLE_TTL_MS` (D-06) — 8 hours, a full workday. The TTL itself is never
 * disableable: a forgotten tab on somebody else's machine is exactly what it exists to end (D-01).
 */
export const TERMINAL_IDLE_TTL_CEILING_MS = 8 * 60 * 60 * 1_000;

const terminalIdleTtl = z.coerce
  .number()
  .int()
  .min(TERMINAL_IDLE_TTL_FLOOR_MS)
  .max(TERMINAL_IDLE_TTL_CEILING_MS);

/**
 * Floor of `RC_TERMINAL_DETACH_GRACE_MS` (D-06) — reloading the page has to fit inside it, and a
 * window shorter than this would make an ordinary reload race its own reconnect.
 */
export const TERMINAL_DETACH_GRACE_FLOOR_MS = 10_000;

/** Ceiling of `RC_TERMINAL_DETACH_GRACE_MS` (D-06) — past 10 minutes it is not a grace period any more. */
export const TERMINAL_DETACH_GRACE_CEILING_MS = 10 * 60 * 1_000;

const terminalDetachGrace = z.coerce
  .number()
  .int()
  .min(TERMINAL_DETACH_GRACE_FLOOR_MS)
  .max(TERMINAL_DETACH_GRACE_CEILING_MS);

export const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']),
  RC_BACKEND_PORT: port,
  RC_WEB_PORT: port,
  DATABASE_URL: z.string().min(1).startsWith('postgres'),
  OIDC_ISSUER: z.url(),
  OIDC_ADDITIONAL_ISSUERS: additionalIssuers,
  OIDC_AUDIENCE: z.string().min(1),
  OIDC_CLIENT_ID_WEB: z.string().min(1),
  OIDC_CLIENT_ID_MOBILE: z.string().min(1),
  OIDC_SCOPES: z.string().min(1),
  RC_WORKSPACE_ALLOWLIST_FILE: z.string().min(1),
  RC_PID_FILE: pidFile,
  RC_TERMINAL_STEP_UP_WINDOW_MS: terminalStepUpWindow,
  // The devices (plan 17): the login a device's approval needs to be within, when an approved one
  // reads as inactive, and when — if ever — it is revoked for it. All three may be absent: an
  // installation from before them boots with the defaults the plan decided (D-09, D-12).
  RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS: deviceApprovalStepUpWindow,
  RC_DEVICE_INACTIVE_AFTER_DAYS: deviceInactiveAfterDays,
  RC_DEVICE_INACTIVE_REVOKE_DAYS: deviceInactiveRevokeDays,
  RC_TERMINAL_MAX_PER_USER: terminalMaxPerUser,
  RC_TERMINAL_MAX_CONCURRENT: terminalMaxConcurrent,
  RC_TERMINAL_SCROLLBACK_LINES: terminalScrollbackLines,
  RC_TERMINAL_IDLE_TTL_MS: terminalIdleTtl,
  RC_TERMINAL_DETACH_GRACE_MS: terminalDetachGrace,
  RC_SESSION_MAX_CONCURRENT: z.coerce.number().int().min(1).max(100),
  RC_SESSION_MIN_CONCURRENT: z.coerce.number().int().min(1).max(100),
  RC_SESSION_MEMORY_FRACTION: z.coerce.number().positive().max(1),
  RC_SESSION_MEMORY_MB: z.coerce.number().int().min(64),
  RC_SESSION_IDLE_TTL_MS: sessionIdleTtl,
  RC_WS_MAX_FRAMES_PER_SECOND: z.coerce.number().int().min(1),
  RC_WS_MAX_FRAME_BYTES: z.coerce.number().int().min(1_024),
  RC_WS_MAX_ATTACHED_SESSIONS: z.coerce.number().int().min(1),
  RC_TRUSTED_PROXIES: trustedProxies,
  RC_DECISION_REMINDERS: decisionReminders,
  RC_DECISION_TICK_MS: decisionTick,
  RC_WORKFLOW_MAX_DEPTH: z.coerce.number().int().min(1).max(50).default(5),
  RC_WORKFLOW_MAX_RUNS_PER_HOUR: z.coerce.number().int().min(1).max(10_000).default(60),
  RC_WORKFLOW_MAX_TIMEOUT: workflowTimeoutCeiling,
  RC_WORKFLOW_MAX_COST_USD: workflowCostCeiling,
  RC_WORKFLOW_MAX_SESSIONS: z.coerce.number().int().min(1).max(10_000).default(200),
  // How long a workflow is waited for to say whether it answers a question (plan 35, B-05).
  RC_WORKFLOW_CLAIM_TIMEOUT_MS: z.coerce.number().int().min(100).max(60_000).default(2_000),
  // How many responders of workflows may be alive at once (plan 35, D-17).
  RC_WORKFLOW_MAX_RESPONDERS: z.coerce.number().int().min(1).max(100).default(2),
  RC_WORKFLOW_MAX_VISITS: z.coerce.number().int().min(1).max(1_000).default(10),
  RC_WORKFLOW_MAX_PARALLEL: z.coerce.number().int().min(1).max(100).default(10),
  // How long a session of a run holds a question, a plan or a permission before it parks (plan 34,
  // D-27): between a second and a day; a step's `holdFor` goes up to six times it.
  RC_WORKFLOW_HOLD_FOR_MS: z.coerce.number().int().min(1_000).max(86_400_000).default(600_000),
  RC_WORKFLOW_MAX_WATCHERS: z.coerce.number().int().min(0).max(1_000).default(20),
  RC_WORKFLOW_HELD_MAX: z.coerce.number().int().min(1).max(1_000).default(20),
  RC_WORKFLOW_HELD_TTL: workflowDuration('24h'),
  RC_WORKFLOW_IMPORT_MAX_FILE_BYTES: z.coerce
    .number()
    .int()
    .min(1_024)
    .max(16_777_216)
    .default(262_144),
  RC_WORKFLOW_IMPORT_MAX_ENTRIES: z.coerce.number().int().min(1).max(1_000).default(100),
  RC_WORKFLOW_IMPORT_MAX_ZIP_BYTES: z.coerce
    .number()
    .int()
    .min(1_024)
    .max(268_435_456)
    .default(2_097_152),
  RC_WORKFLOW_IMPORT_MAX_UNZIPPED_BYTES: z.coerce
    .number()
    .int()
    .min(1_024)
    .max(1_073_741_824)
    .default(8_388_608),
  RC_WORKFLOW_IMPORT_MAX_ALIASES: z.coerce.number().int().min(0).max(100_000).default(1_000),
  RC_WORKFLOW_RUN_EXPORT_MAX_RUNS: z.coerce.number().int().min(1).max(10_000).default(200),
  RC_WORKFLOW_RUN_IMPORT_MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .min(1_024)
    .max(4_294_967_296)
    .default(67_108_864),
  RC_WORKFLOW_RUN_IMPORT_MAX_ENTRY_BYTES: z.coerce
    .number()
    .int()
    .min(1_024)
    .max(4_294_967_296)
    .default(33_554_432),
  RC_WORKFLOW_RUN_IMPORT_MAX_UNZIPPED_BYTES: z.coerce
    .number()
    .int()
    .min(1_024)
    .max(17_179_869_184)
    .default(268_435_456),
  RC_WORKFLOW_RUN_IMPORT_MAX_ENTRIES: z.coerce.number().int().min(1).max(100_000).default(2_000),
  RC_WORKFLOW_RUN_IMPORT_MAX_RATIO: z.coerce.number().int().min(1).max(10_000).default(100),
  RC_WORKFLOW_RUN_LOG_MAX_BYTES: z.coerce
    .number()
    .int()
    .min(1_024)
    .max(1_073_741_824)
    .default(2_097_152),
  // How often the job of the schedules looks for the times that came due (plan 37, B-13): `runtime` —
  // the job reads it at each re-arm. A time fires at most this late; the e2e stack sets a short one.
  RC_WORKFLOW_SCHEDULE_TICK_MS: z.coerce.number().int().min(1_000).max(300_000).default(30_000),
  RC_WORKFLOW_RUN_EXPORT_MAX_BYTES: z.coerce
    .number()
    .int()
    .min(1_024)
    .max(8_589_934_592)
    .default(536_870_912),
  // `0` is a deliberate sentinel for "no ceiling" — a session may run forever, at whatever it
  // costs — and is the only zero this schema accepts for a limit, stated once here rather than
  // read as an absence: a missing variable still refuses the boot, same as any other.
  RC_SESSION_MAX_TURNS: z.coerce.number().int().min(0),
  RC_SESSION_MAX_BUDGET_USD: z.coerce.number().min(0),
  // Compacts the conversation on its own as the context fills, the same choice the CLI's own
  // interactive terminal and the VS Code extension make by default. `0` is the sentinel for the
  // engine's own window — stated, never left to the engine's own default this build does not pin.
  RC_SESSION_AUTO_COMPACT_ENABLED: z.enum(['true', 'false']),
  RC_SESSION_AUTO_COMPACT_WINDOW: z.coerce.number().int().min(0),
  // The coding agents this installation drives, by name, comma-separated — every registered one when
  // empty — and the one a session opens on when the client names none (plan 28, B-09). A name no
  // adapter registers refuses the boot, in the composition that knows the adapters.
  RC_ENGINES_ENABLED: z.string().optional(),
  RC_ENGINE_DEFAULT: z.string().optional(),
  // The canonical modes, and the names before them (`default`, `plan`) read as theirs (plan 28, B-26).
  RC_SESSION_DEFAULT_PERMISSION_MODE: z
    .string()
    .transform((value) => canonicalPermissionMode(value))
    .refine((mode) => mode !== null, { message: `must be one of ${PERMISSION_MODES.join(', ')}` })
    .transform((mode) => mode as PermissionMode),
  RC_PERMISSION_TIMEOUT_MS: z.coerce.number().int().positive(),
  RC_QUESTION_TIMEOUT_MS: z.coerce.number().int().positive(),
  RC_PERMISSION_EXTENSION_MS: z.coerce.number().int().positive(),
  RC_PERMISSION_MAX_EXTENSIONS: z.coerce.number().int().min(0),
  RC_PERMISSION_RULE_LIFETIME_MS: z.coerce.number().int().positive(),
  RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS: ruleLifetime,
  RC_PERMISSION_RULE_MAX_LIFETIME_MS: ruleLifetime,
  // A `deny` rule's own default and ceiling — longer-lived than `allow`'s, never shorter (plan 15,
  // D-04): a forgotten `deny` recuses, never exposes.
  RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS: ruleDenyLifetime,
  RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS: ruleDenyLifetime,
  // How long after a revocation "undo" still works with no second step (plan 15, D-11) — bounded by
  // RULE_RESTORE_WINDOW_CEILING_MS so undo never drifts into a second way to grant.
  RC_PERMISSION_RULE_RESTORE_WINDOW_MS: ruleRestoreWindow,
  RC_PUSH_ENDPOINT: z.url(),
  RC_PUSH_CREDENTIALS_FILE: z.string().min(1),
  RC_PUSH_SCOPE: z.string().min(1),
  RC_MCP_SECRET_KEY_FILE: z.string().min(1),
  // The SMTP server of the workflows' mail (plan 37, B-05): absent is mail switched off, never a boot
  // that stops; `none` only for localhost, a sender once there is a server (S-12).
  ...mailVariables,
  // The ceilings of a webhook call (plan 37, B-09): `runtime` — the caller reads them at each call.
  // The time covers connection, redirects and answer; the bytes are the whole answer a step keeps
  // (D-12): past them it fails with `responseTooLarge`, never cut short.
  RC_WEBHOOK_TIMEOUT_MS: z.coerce.number().int().min(100).max(300_000).default(10_000),
  RC_WEBHOOK_MAX_RESPONSE_BYTES: z.coerce
    .number()
    .int()
    .min(1_024)
    .max(67_108_864)
    .default(1_048_576),
  RC_CHECKPOINT_DIR: z.string().min(1),
  RC_CHECKPOINT_MAX_FILE_BYTES: z.coerce.number().int().positive(),
  RC_CHECKPOINT_MAX_STORE_BYTES: z.coerce.number().int().positive(),
  // The floor is not a preference: a window below it stops the boot, rather than being raised to
  // it in silence. A floor that a variable can lower is not a floor.
  RC_AUDIT_RETENTION_DAYS: z.coerce.number().int().min(AUDIT_RETENTION_FLOOR_DAYS).max(36_500),
  RC_AUDIT_PURGE_INTERVAL_MS: purgeInterval,
  // How many days the usage of each turn is kept (plan 16, D-07) — optional, with a default: the
  // usage screen is not a security boundary, and a machine configured before it still boots.
  RC_USAGE_RETENTION_DAYS: usageRetentionDays,
  // The ceilings of the explorer and the editor (plan 07, D-04 and D-10): provisional numbers
  // until they are measured, which is why they are here and not constants.
  RC_FILES_TREE_MAX_ENTRIES: z.coerce.number().int().min(1),
  RC_FILES_LARGE_FILE_BYTES: z.coerce.number().int().min(1),
  RC_FILES_MAX_EDIT_BYTES: z.coerce.number().int().min(1),
  RC_FILES_COPY_MAX_ENTRIES: z.coerce.number().int().min(1),
  RC_FILES_COPY_MAX_BYTES: z.coerce.number().int().min(1),
  RC_FILES_DELETE_COUNT_CAP: z.coerce.number().int().min(1),
  // The watcher of the open folder (plan 07, B-20, B-21, B-23): how long changes gather, how many
  // one event carries, how many folders one connection follows, and how far behind a socket may
  // fall before its events turn into one `overflow`.
  RC_FILES_WATCH_WINDOW_MS: z.coerce.number().int().min(1).max(10_000),
  RC_FILES_WATCH_MAX_CHANGES: z.coerce.number().int().min(1),
  RC_FILES_WATCH_MAX_PER_CONNECTION: z.coerce.number().int().min(1),
  RC_FILES_WATCH_MAX_BUFFERED_BYTES: z.coerce.number().int().min(1),
  // Previews and transfer (plan 07, D-16): what one download, one zip and one upload may carry —
  // provisional until the blob a phone's browser holds is measured.
  RC_FILES_DOWNLOAD_MAX_BYTES: z.coerce.number().int().min(1),
  RC_FILES_ARCHIVE_MAX_ENTRIES: z.coerce.number().int().min(1),
  RC_FILES_UPLOAD_MAX_BYTES: z.coerce.number().int().min(1),
  RC_FILES_UPLOAD_MAX_ENTRIES: z.coerce.number().int().min(1),
  RC_FILES_UPLOAD_MAX_TOTAL_BYTES: z.coerce.number().int().min(1),
  // The local history (plan 07, D-17): where the versions live, and how much of them is kept.
  RC_FILES_HISTORY_DIR: z.string().min(1),
  RC_FILES_HISTORY_MAX_FILE_BYTES: z.coerce.number().int().min(1),
  RC_FILES_HISTORY_MAX_PER_FILE: z.coerce.number().int().min(1),
  RC_FILES_HISTORY_MAX_STORE_BYTES: z.coerce.number().int().min(1),
  RC_FILES_HISTORY_RETENTION_DAYS: z.coerce.number().int().min(1).max(36_500),
  RC_FILES_HISTORY_MAX_BATCH_ENTRIES: z.coerce.number().int().min(1),
  // The search engine (plan 11, D-06): provisional numbers, measured against this repository and
  // a large public one before the phase that uses them closes. `RC_RIPGREP_PATH` overrides the
  // pinned `@vscode/ripgrep` binary (D-01) — absent or empty means the pinned one; set, it must
  // resolve, run and report at least the minimum version, or the boot stops (ADR-016).
  RC_RIPGREP_PATH: z.string().optional(),
  RC_SEARCH_MAX_MATCHES: z.coerce.number().int().min(1),
  RC_SEARCH_LOCATE_MAX_FILES: z.coerce.number().int().min(1),
  RC_SEARCH_LOCATE_DEFAULT_RESULTS: z.coerce.number().int().min(1),
  RC_SEARCH_LOCATE_MAX_RESULTS: z.coerce.number().int().min(1),
  RC_SEARCH_PREVIEW_CONTEXT_CHARS: z.coerce.number().int().min(1),
  RC_SEARCH_MAX_FILE_BYTES: z.coerce.number().int().min(1),
  RC_SEARCH_MULTILINE_MAX_FILE_BYTES: z.coerce.number().int().min(1),
  RC_SEARCH_MAX_CONCURRENT_PER_USER: z.coerce.number().int().min(1),
  RC_SEARCH_TIMEOUT_MS: z.coerce.number().int().min(1),
  RC_SEARCH_REPLACE_MAX_FILES: z.coerce.number().int().min(1),
  RC_SEARCH_PROCESS_MAX_BYTES: z.coerce.number().int().min(1),
  RC_SEARCH_LOCATE_CACHE_TTL_MS: z.coerce.number().int().min(0),
  // How recently a conversation begun elsewhere has to have been written to read as active there
  // (plan 08, D-06): an estimate, measured against how long one tool leaves the transcript unwritten.
  RC_TRANSCRIPT_ACTIVE_WINDOW_SECONDS: z.coerce.number().int().min(1).max(86_400),
  // Plan 22: the whole output of a tool and the image of a prompt, served on demand (D-08, D-10) …
  RC_TRANSCRIPT_TOOL_RESULT_MAX_BYTES: z.coerce.number().int().min(1_024).max(16_777_216),
  RC_TRANSCRIPT_IMAGE_MAX_BYTES: z.coerce.number().int().min(1_024).max(67_108_864),
  // … and the follower of a conversation begun elsewhere: its two intervals and its ceilings (D-11).
  RC_TRANSCRIPT_FOLLOW_ACTIVE_MS: z.coerce.number().int().min(100).max(60_000),
  RC_TRANSCRIPT_FOLLOW_IDLE_MS: z.coerce.number().int().min(100).max(600_000),
  RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION: z.coerce.number().int().min(1).max(64),
  RC_TRANSCRIPT_FOLLOW_MAX: z.coerce.number().int().min(1).max(256),
  // The logs and diagnostics (plan 18): who operates the installation, how much of the backend's log
  // the buffer keeps, and how many live follows of it there may be. All may be absent: nobody, 32 MB,
  // two per connection and eight in all (D-02, D-10, D-27).
  RC_OPERATOR_SUBS: operatorSubjects,
  RC_LOG_BUFFER_BYTES: logBufferBytes,
  RC_LOG_FOLLOW_MAX_PER_CONNECTION: logFollowCeiling(16),
  RC_LOG_FOLLOW_MAX: logFollowCeiling(64),
  RC_LOG_LEVEL_ELEVATED_WARN_MINUTES: logLevelElevatedWarnMinutes,
  RC_ATTACHMENT_MAX_BYTES: z.coerce.number().int().min(1_024).max(ATTACHMENT_BYTES_CEILING),
  RC_ATTACHMENT_TTL_SECONDS: z.coerce.number().int().min(1).max(86_400),
  RC_ATTACHMENT_MEMORY_BYTES: z.coerce.number().int().min(1_024),
  RC_CONTEXT_WARN_PERCENT: z.coerce.number().int().min(1).max(100),
  RC_CONTEXT_DRAFT_WINDOW_TOKENS: z.coerce.number().int().min(1_000),
  RC_CONTEXT_MAX_BYTES: z.coerce.number().int().min(1_024),
});

/**
 * The relations between variables that the variables alone cannot state.
 *
 * A default above the ceiling would make every rule granted from an approval card a rule the
 * installation refuses — the product would be configured to reject its own default.
 */
const consistentEnvironment = environmentSchema
  // An issuer listed twice is a list somebody got wrong — refused, not deduplicated in silence.
  .refine((env) => distinctIssuers([env.OIDC_ISSUER, ...env.OIDC_ADDITIONAL_ISSUERS]), {
    path: ['OIDC_ADDITIONAL_ISSUERS'],
    message: 'must not repeat an issuer, OIDC_ISSUER included',
  })
  .refine(
    (env) => env.RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS <= env.RC_PERMISSION_RULE_MAX_LIFETIME_MS,
    {
      path: ['RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS'],
      message: 'must not be greater than RC_PERMISSION_RULE_MAX_LIFETIME_MS',
    },
  )
  .refine(
    (env) =>
      env.RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS <=
      env.RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS,
    {
      path: ['RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS'],
      message: 'must not be greater than RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS',
    },
  )
  // A floor above the ceiling is a capacity nobody can compute: refused at boot, not resolved in
  // favour of one of the two in silence.
  // Memory for fewer bytes than one attachment would hold none, and refuse every upload in silence.
  .refine((env) => env.RC_ATTACHMENT_MAX_BYTES <= env.RC_ATTACHMENT_MEMORY_BYTES, {
    path: ['RC_ATTACHMENT_MAX_BYTES'],
    message: 'must not be greater than RC_ATTACHMENT_MEMORY_BYTES',
  })
  .refine((env) => env.RC_SESSION_MIN_CONCURRENT <= env.RC_SESSION_MAX_CONCURRENT, {
    path: ['RC_SESSION_MIN_CONCURRENT'],
    message: 'must not be greater than RC_SESSION_MAX_CONCURRENT',
  })
  // A light-mode threshold above the editing ceiling would be a mode no file can ever reach.
  .refine((env) => env.RC_FILES_LARGE_FILE_BYTES <= env.RC_FILES_MAX_EDIT_BYTES, {
    path: ['RC_FILES_LARGE_FILE_BYTES'],
    message: 'must not be greater than RC_FILES_MAX_EDIT_BYTES',
  })
  // One file above the ceiling of the whole upload could never be sent, whatever came with it.
  .refine((env) => env.RC_FILES_UPLOAD_MAX_BYTES <= env.RC_FILES_UPLOAD_MAX_TOTAL_BYTES, {
    path: ['RC_FILES_UPLOAD_MAX_BYTES'],
    message: 'must not be greater than RC_FILES_UPLOAD_MAX_TOTAL_BYTES',
  })
  // A conversation at rest looked at more often than one being written is the adaptive tick upside down.
  .refine((env) => env.RC_TRANSCRIPT_FOLLOW_ACTIVE_MS <= env.RC_TRANSCRIPT_FOLLOW_IDLE_MS, {
    path: ['RC_TRANSCRIPT_FOLLOW_ACTIVE_MS'],
    message: 'must not be greater than RC_TRANSCRIPT_FOLLOW_IDLE_MS',
  })
  // One connection allowed more than the whole server would be a ceiling no connection can reach.
  .refine((env) => env.RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION <= env.RC_TRANSCRIPT_FOLLOW_MAX, {
    path: ['RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION'],
    message: 'must not be greater than RC_TRANSCRIPT_FOLLOW_MAX',
  })
  // The same, for the live follows of the log — with the defaults of whichever is absent.
  .refine((env) => logFollowOf(env).maxPerConnection <= logFollowOf(env).max, {
    path: ['RC_LOG_FOLLOW_MAX_PER_CONNECTION'],
    message: 'must not be greater than RC_LOG_FOLLOW_MAX',
  })
  // The SMTP server's own relations (plan 37, S-12).
  .superRefine(checkMail);

/**
 * The shape the schema accepts, before validation: every variable of the core, and whatever the
 * engines' extensions read beside them ({@link EngineEnvironment}).
 */
export type RawEnvironment = Record<keyof z.infer<typeof environmentSchema>, string | undefined> &
  Readonly<Partial<Record<string, string | undefined>>>;

/** What the core reads of one engine's own variables. */
export interface EngineSettings {
  /** The model a session of the engine opens with when nobody chose one — `null` for its own. */
  readonly defaultModel: string | null;
}

/**
 * The variables of one engine's extension, validated at boot with the core's (plan 28, B-37): each
 * extension declares its own — the core knows none of them by name — and the composition hands them
 * to {@link loadConfig}. A model is an engine's word, so the default model is one per engine.
 */
export interface EngineEnvironment {
  /** The engine, by the name its port registers. */
  readonly engine: string;

  /** Its variables on the settings screen (ADR-033): where they go, their schema, their values. */
  readonly settings?: EngineSettingsDeclaration;

  /** @throws {ConfigurationError} listing every problem of the engine's variables */
  load(source: RawEnvironment): EngineSettings;
}

/** The validated configuration, in the vocabulary of the code rather than of the shell. */
export interface AppConfig {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly logLevel: string;
  readonly port: number;
  readonly webOrigin: string;
  readonly databaseUrl: string;
  /** Absolute path of the workspace allowlist file — the one piece of config that is not a
   *  variable, because it is the security boundary of the product (D-02). */
  readonly workspaceAllowlistFile: string;
  /** Absolute path the process writes its pid to, or `null` when it writes none. */
  readonly pidFile: string | null;
  /** What a session may cost this installation, and what it opens with. */
  readonly session: {
    /**
     * What the number of concurrent sessions is derived from.
     *
     * Not the number itself: that comes out of the machine's RAM at boot, held between the floor
     * and the ceiling — ~222 MB of RSS and exactly one subprocess per session were measured, and a
     * fixed ten is 2.2 GB on a laptop with 4 GB as much as on one with 64
     * ([D-01](../../../../docs/plans/05-hardening-operations/decisions.md)).
     */
    readonly capacity: {
      readonly floor: number;
      readonly ceiling: number;
      readonly memoryFraction: number;
      readonly perSessionBytes: number;
    };

    /**
     * How long a session may sit with nothing happening before it is closed — `null` when the
     * reaper is switched off (D-02).
     */
    readonly idleTtlMs: number | null;
    readonly limits: {
      readonly maxBudgetUsd: number;
      readonly maxTurns: number;
      readonly autoCompactEnabled: boolean;
      readonly autoCompactWindow: number;
    };

    /**
     * What a session opens with when nobody chose: the model of each engine that configures one
     * (plan 28, B-37), and the mode, canonical and every engine's.
     */
    readonly defaults: {
      readonly models: Readonly<Record<string, string>>;
      readonly permissionMode: PermissionMode;
    };
  };

  /**
   * Which coding agents this installation drives (ADR-025): the names enabled — empty for every
   * engine an adapter registers — and the default, `null` for the first one enabled.
   */
  readonly engines: { readonly enabled: readonly string[]; readonly default: string | null };

  /**
   * What one WebSocket connection may send, announced in `connection.ready`.
   *
   * From configuration because a client that knows the limit does not have to find it by being
   * refused, and because the limit that fits a laptop is not the one that fits a shared box.
   */
  readonly websocket: {
    readonly maxFramesPerSecond: number;
    readonly maxFrameBytes: number;
    readonly maxAttachedSessions: number;

    /**
     * The proxies whose `X-Forwarded-For` names the client (plan 14, D-06) — empty, the TCP peer is
     * the client, and a header nobody vouched for is never read.
     */
    readonly trustedProxies: readonly string[];
  };

  /**
   * The numbers a permission request lives by.
   *
   * All of them from configuration, none of them ever from a client. Our timeout is the only
   * protection against a session that hangs for ever — the CLI imposes none, measured — so a
   * client that could choose it could switch it off
   * ([D-09](../../../../docs/plans/01-live-session/decisions.md)).
   */
  readonly permission: {
    readonly timeoutMs: number;
    /** How long a question of the agent waits — longer than a permission (plan 24, D-07). */
    readonly questionTimeoutMs: number;
    /** How long a request of a run's session waits — the ceiling of a run (plan 34, B-23). */
    readonly workflowTimeoutMs: number;
    /** How long a workflow is waited for to take a question or a plan (plan 35, B-05). */
    readonly claimTimeoutMs: number;
    readonly extensionMs: number;
    readonly maxExtensions: number;
    readonly ruleLifetimeMs: number;
    /** How long a `project` or `always` rule lives when nobody said how long. */
    readonly ruleDefaultLifetimeMs: number;
    /** The longest one may live — itself bounded by {@link RULE_LIFETIME_CEILING_MS}. */
    readonly ruleMaxLifetimeMs: number;
    /** How long a `deny` rule lives when nobody said how long — its own, longer, default. */
    readonly ruleDenyDefaultLifetimeMs: number;
    /** The longest a `deny` may live — bounded by {@link RULE_DENY_LIFETIME_CEILING_MS}. */
    readonly ruleDenyMaxLifetimeMs: number;
    /** How long "undo" a revocation works with no second step — bounded by {@link RULE_RESTORE_WINDOW_CEILING_MS}. */
    readonly ruleRestoreWindowMs: number;
  };

  /** The workflows (plan 32): the ceilings of the installation (D-22) and the queue of the pause (D-18). */
  readonly workflow: {
    readonly ceilings: WorkflowCeilings;
    /** How many responders may be alive at once — beside the global limit of sessions (plan 35, D-17). */
    readonly maxResponders: number;
    /** How many folders the workflows of the installation may watch at once (D-09). */
    readonly maxWatchers: number;
    /** How many triggers one workflow may hold while the global switch is on, and for how long. */
    readonly held: { readonly max: number; readonly ttlMs: number };
    /** What an import reads at most (D-30) — past it the file is refused, before anything is kept. */
    readonly imports: WorkflowImportLimits;
    /** What an export of many runs takes at most (plan 33, D-07) — counted before a byte leaves. */
    readonly runExports: { readonly runs: number; readonly bytes: number };
    /** What an import of runs reads at most, each ceiling measured (plan 33, D-07, D-16). */
    readonly runImports: RunImportLimits;
    /**
     * How often the job of the schedules looks for the times that came due (plan 37, B-13) —
     * `runtime`: the job holds this very object and reads it at each re-arm (D-27).
     */
    readonly scheduleTickMs: number;
  };

  /** The decision box (plan 31). */
  readonly decision: {
    /** The reminder steps, in milliseconds after a decision opened, ascending (D-10). */
    readonly reminderStepsMs: readonly number[];
    /** How often the deadlines and the reminders are looked at; `null` when the two are off. */
    readonly tickMs: number | null;
  };

  /**
   * How a notification reaches a phone.
   *
   * Three values and not one line of vendor anywhere: the endpoint to post to, the file holding
   * the service account that signs the exchange, and the scope that exchange asks for. Changing
   * provider is changing these three ([AGENTS.md](../../../../AGENTS.md)).
   *
   * The credential is a **file** rather than a variable, like the workspace allowlist and for a
   * related reason: a private key in an environment variable is a private key in every process
   * listing and every crash dump. Unlike the allowlist, a missing one does not stop the boot —
   * push is a best effort beside a deadline that is not, and a backend that refused to start
   * because nobody has set up notifications yet would trade the product for one of its
   * conveniences.
   */
  readonly push: {
    readonly endpoint: string;
    readonly credentialsFile: string;
    readonly scope: string;
  };

  /**
   * Where the key that encrypts an MCP server's env and header values lives (plan 13, D-02) — a
   * **file**, the same discipline as {@link push}'s credential and for the same reason. Read
   * lazily: a missing or unusable key file does not stop the boot, and only a server **with** a
   * secret is refused until there is one ({@link import('@domain/mcp').SecretStoreUnavailableError}).
   */
  readonly mcp: {
    readonly secretKeyFile: string;
  };

  /**
   * The SMTP server the workflows' mail leaves through (plan 37, ADR-031) — `smtp: null` is mail
   * switched off: the backend runs, and every workflow that mails is invalid. The password is a
   * **file**, read when a mail goes out, like {@link push}'s credential.
   */
  readonly mail: MailConfig;

  /**
   * The ceilings of a webhook call (plan 37, B-09, D-12) — `runtime`: the caller holds this very
   * object and reads it at each call, so a change on the settings screen reaches the next call.
   */
  readonly webhook: {
    readonly timeoutMs: number;
    readonly maxResponseBytes: number;
  };

  /**
   * How long the trail is kept, and how often it is cut back to that.
   *
   * `purgeIntervalMs` is `null` when the job is switched off — on purpose, and said out loud at
   * boot, because the retention then depends on somebody running `pnpm db purge`.
   */
  readonly audit: {
    readonly retentionDays: number;
    readonly purgeIntervalMs: number | null;
  };

  /** How long the usage of each turn is kept before the purge removes it (plan 16, B-12, D-07). */
  readonly usage: {
    readonly retentionDays: number;
  };

  /** Where the undo snapshots live, and how much room they may take. */
  readonly checkpoints: {
    readonly directory: string;
    readonly maxFileBytes: number;
    readonly maxStoreBytes: number;
  };

  /** The ceilings of the explorer and the editor (plan 07). */
  readonly files: FileLimits & {
    /**
     * The largest body a route under `/files` accepts: twice the editing ceiling, which is what the
     * JSON of a file at the ceiling takes with its quotes and backslashes escaped. Above it the body
     * parser answers `413` `PAYLOAD_TOO_LARGE`; between it and the ceiling, the save does
     * (`FILE_TOO_LARGE`).
     */
    readonly requestBodyBytes: number;

    /** The watcher of the open folder: its window and ceilings (plan 07, B-20…B-23). */
    readonly watch: WatchSettings & {
      /** Past this many bytes waiting on a socket, its changes are owed as one `overflow`. */
      readonly maxBufferedBytes: number;
    };

    /** Previews, downloads and uploads (plan 07, F7 · D-16). */
    readonly transfer: TransferLimits;

    /** The local history: where its versions live, and how many are kept (plan 07, F8 · D-17). */
    readonly history: HistoryLimits & { readonly directory: string };
  };

  /**
   * The search engine (plan 11): where the pinned ripgrep binary is overridden from, and the
   * ceilings of D-06, provisional until the phase that uses them measures and closes them.
   */
  readonly search: {
    /** `RC_RIPGREP_PATH`, when it overrides the pinned `@vscode/ripgrep` binary — never `rg` on
     *  the `PATH` (ADR-016). */
    readonly ripgrepPathOverride: string | null;
    readonly maxMatches: number;
    readonly locate: {
      readonly maxFiles: number;
      readonly defaultResults: number;
      readonly maxResults: number;
      readonly cacheTtlMs: number;
    };
    readonly previewContextChars: number;
    readonly maxFileBytes: number;
    readonly multilineMaxFileBytes: number;
    readonly maxConcurrentPerUser: number;
    readonly timeoutMs: number;
    readonly replaceMaxFiles: number;
    readonly processMaxBytes: number;
  };

  /** What the history says about each conversation beyond what the engine reports (plan 08, B-08). */
  readonly transcript: {
    /**
     * How recently a conversation begun elsewhere was written for it to read as `activeElsewhere`.
     *
     * A heuristic and said to be one: a transcript written seconds ago almost certainly has a writer,
     * and one silent for minutes may still have one running a long tool — 40 s of `Bash` left the
     * file 40 s unwritten, measured (D-06).
     */
    readonly activeWindowMs: number;

    /** The most of a tool's output the route serves before it cuts the middle out (plan 22, D-08). */
    readonly toolResultMaxBytes: number;

    /** The largest image of a prompt the route serves (plan 22, D-10). */
    readonly imageMaxBytes: number;

    /** The follower of a conversation begun elsewhere (plan 22, D-11). */
    readonly follow: FollowSettings;
  };

  /**
   * What the composer of the panel takes (plan 08, F5): the ceilings of an attachment and of all of
   * them in memory, how long one is held, and how the set of context warns and refuses (D-02, D-23).
   */
  readonly composer: {
    readonly attachments: AttachmentLimits;
    readonly context: Omit<ComposerLimits, 'attachmentMaxBytes' | 'attachmentImageTypes'>;
  };

  readonly oidc: {
    /**
     * Every issuer whose tokens are accepted (ADR-021), never empty. The first is `OIDC_ISSUER`:
     * the one the web signs in with, and whose token endpoint the backend calls for it.
     */
    readonly issuers: readonly [string, ...string[]];
    readonly audience: string;
    readonly webClientId: string;
    readonly mobileClientId: string;
    readonly scopes: string;
  };

  /** The logs and diagnostics (plan 18). */
  readonly diagnostics: {
    /** The `sub`s of the operators — empty is nobody (D-02). */
    readonly operators: readonly string[];
    /** The ceiling of the buffer of the backend's log in bytes; `0` switches it off (D-10). */
    readonly bufferBytes: number;
    /** The ceilings of the live follows of the log (B-36). */
    readonly follow: { readonly maxPerConnection: number; readonly max: number };
    /** How long the level may stay above `LOG_LEVEL` before the health warns, in minutes (D-06). */
    readonly levelElevatedWarnMinutes: number;
  };

  /** What the devices are configured with (plan 17). */
  readonly devices: {
    /**
     * How long ago `auth_time` may be for a caller to approve a device (D-12). Between
     * {@link DEVICE_APPROVAL_STEP_UP_WINDOW_FLOOR_MS} and
     * {@link DEVICE_APPROVAL_STEP_UP_WINDOW_CEILING_MS}, enforced at boot; absent is
     * {@link DEVICE_APPROVAL_STEP_UP_WINDOW_DEFAULT_MS}.
     */
    readonly approvalStepUpWindowMs: number;

    /** How long an approved device may go unseen before it is flagged as inactive (D-09). */
    readonly inactiveAfterMs: number;

    /**
     * How long an approved device may go unseen before the sweep revokes it — `null`, the default,
     * when it never does (D-09). Never under {@link DEVICE_INACTIVE_REVOKE_FLOOR_DAYS} days.
     */
    readonly inactiveRevokeAfterMs: number | null;
  };

  /** What the integrated terminal is configured with (plan 12). */
  readonly terminal: {
    /**
     * How long ago `auth_time` may be for a caller to open or reattach a terminal (D-02). Between
     * {@link TERMINAL_STEP_UP_WINDOW_FLOOR_MS} and {@link TERMINAL_STEP_UP_WINDOW_CEILING_MS},
     * enforced at boot.
     */
    readonly stepUpWindowMs: number;

    /** The per-user and installation-wide ceilings a terminal may open against (D-06). */
    readonly limits: {
      readonly maxPerUser: number;
      readonly maxConcurrent: number;
    };

    /**
     * Lines of scrollback the headless mirror of a terminal keeps, for a reattach to replay
     * (D-07). Between {@link TERMINAL_SCROLLBACK_LINES_FLOOR} and
     * {@link TERMINAL_SCROLLBACK_LINES_CEILING}, enforced at boot.
     */
    readonly scrollbackLines: number;

    /**
     * How long a terminal may sit with no **human input** before it ends with `idleTimeout` (D-06,
     * B-11) — output alone never counts. Between {@link TERMINAL_IDLE_TTL_FLOOR_MS} and
     * {@link TERMINAL_IDLE_TTL_CEILING_MS}, enforced at boot; never `null` — this TTL has no "off".
     */
    readonly idleTtlMs: number;

    /**
     * How long a terminal may sit with nobody watching before it ends with `viewerGone` (D-06,
     * B-11). Between {@link TERMINAL_DETACH_GRACE_FLOOR_MS} and
     * {@link TERMINAL_DETACH_GRACE_CEILING_MS}, enforced at boot.
     */
    readonly detachGraceMs: number;
  };
}

/**
/** The search engine's slice of {@link AppConfig} — its own function so `loadConfig` reads flat. */
function searchConfigOf(env: z.infer<typeof environmentSchema>): AppConfig['search'] {
  return {
    ripgrepPathOverride: env.RC_RIPGREP_PATH?.trim() || null,
    maxMatches: env.RC_SEARCH_MAX_MATCHES,
    locate: {
      maxFiles: env.RC_SEARCH_LOCATE_MAX_FILES,
      defaultResults: env.RC_SEARCH_LOCATE_DEFAULT_RESULTS,
      maxResults: env.RC_SEARCH_LOCATE_MAX_RESULTS,
      cacheTtlMs: env.RC_SEARCH_LOCATE_CACHE_TTL_MS,
    },
    previewContextChars: env.RC_SEARCH_PREVIEW_CONTEXT_CHARS,
    maxFileBytes: env.RC_SEARCH_MAX_FILE_BYTES,
    multilineMaxFileBytes: env.RC_SEARCH_MULTILINE_MAX_FILE_BYTES,
    maxConcurrentPerUser: env.RC_SEARCH_MAX_CONCURRENT_PER_USER,
    timeoutMs: env.RC_SEARCH_TIMEOUT_MS,
    replaceMaxFiles: env.RC_SEARCH_REPLACE_MAX_FILES,
    processMaxBytes: env.RC_SEARCH_PROCESS_MAX_BYTES,
  };
}

/**
 * Validates the environment, or refuses to produce a configuration.
 *
 * @param source the variables as read from the process — passed in, so the test does not have to
 *   mutate the real environment to exercise a missing variable
 * @param engines the variables of each engine's extension, validated with the core's
 * @throws {import('@remote-claude/config').ConfigurationError} listing every problem at once — the
 *   core's and every engine's
 */
export function loadConfig(
  source: RawEnvironment,
  engines: readonly EngineEnvironment[] = [],
): AppConfig {
  const problems: string[] = [];
  const attempt = <T>(read: () => T): T | null => {
    try {
      return read();
    } catch (error) {
      if (!(error instanceof ConfigurationError)) throw error;
      problems.push(...error.problems);
      return null;
    }
  };
  const env = attempt(() => parseEnvironment(consistentEnvironment, source));
  const models = engines.flatMap((engine) => {
    const settings = attempt(() => engine.load(source));
    return settings?.defaultModel == null ? [] : [[engine.engine, settings.defaultModel] as const];
  });
  if (env === null || problems.length > 0) {
    throw new ConfigurationError(problems);
  }

  return {
    nodeEnv: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
    port: env.RC_BACKEND_PORT,
    webOrigin: `http://localhost:${String(env.RC_WEB_PORT)}`,
    databaseUrl: env.DATABASE_URL,
    workspaceAllowlistFile: resolve(env.RC_WORKSPACE_ALLOWLIST_FILE),
    pidFile: env.RC_PID_FILE === 'off' ? null : resolve(env.RC_PID_FILE),
    session: {
      capacity: {
        floor: env.RC_SESSION_MIN_CONCURRENT,
        ceiling: env.RC_SESSION_MAX_CONCURRENT,
        memoryFraction: env.RC_SESSION_MEMORY_FRACTION,
        perSessionBytes: env.RC_SESSION_MEMORY_MB * 1024 * 1024,
      },
      idleTtlMs: env.RC_SESSION_IDLE_TTL_MS === 'off' ? null : env.RC_SESSION_IDLE_TTL_MS,
      limits: {
        maxBudgetUsd: env.RC_SESSION_MAX_BUDGET_USD,
        maxTurns: env.RC_SESSION_MAX_TURNS,
        autoCompactEnabled: env.RC_SESSION_AUTO_COMPACT_ENABLED === 'true',
        autoCompactWindow: env.RC_SESSION_AUTO_COMPACT_WINDOW,
      },
      defaults: {
        models: Object.fromEntries(models),
        permissionMode: env.RC_SESSION_DEFAULT_PERMISSION_MODE,
      },
    },
    engines: {
      enabled: (env.RC_ENGINES_ENABLED ?? '')
        .split(',')
        .map((name) => name.trim())
        .filter((name) => name !== ''),
      default: env.RC_ENGINE_DEFAULT?.trim() || null,
    },
    websocket: {
      maxFramesPerSecond: env.RC_WS_MAX_FRAMES_PER_SECOND,
      maxFrameBytes: env.RC_WS_MAX_FRAME_BYTES,
      maxAttachedSessions: env.RC_WS_MAX_ATTACHED_SESSIONS,
      trustedProxies: env.RC_TRUSTED_PROXIES,
    },
    permission: {
      timeoutMs: env.RC_PERMISSION_TIMEOUT_MS,
      questionTimeoutMs: env.RC_QUESTION_TIMEOUT_MS,
      workflowTimeoutMs: workflowRequestWait(env.RC_WORKFLOW_MAX_TIMEOUT),
      claimTimeoutMs: env.RC_WORKFLOW_CLAIM_TIMEOUT_MS,
      extensionMs: env.RC_PERMISSION_EXTENSION_MS,
      maxExtensions: env.RC_PERMISSION_MAX_EXTENSIONS,
      ruleLifetimeMs: env.RC_PERMISSION_RULE_LIFETIME_MS,
      ruleDefaultLifetimeMs: env.RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS,
      ruleMaxLifetimeMs: env.RC_PERMISSION_RULE_MAX_LIFETIME_MS,
      ruleDenyDefaultLifetimeMs: env.RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS,
      ruleDenyMaxLifetimeMs: env.RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS,
      ruleRestoreWindowMs: env.RC_PERMISSION_RULE_RESTORE_WINDOW_MS,
    },
    workflow: {
      maxResponders: env.RC_WORKFLOW_MAX_RESPONDERS,
      ceilings: {
        maxDepth: env.RC_WORKFLOW_MAX_DEPTH,
        maxRunsPerHour: env.RC_WORKFLOW_MAX_RUNS_PER_HOUR,
        timeoutMs: env.RC_WORKFLOW_MAX_TIMEOUT,
        maxCostUsd: env.RC_WORKFLOW_MAX_COST_USD,
        maxSessions: env.RC_WORKFLOW_MAX_SESSIONS,
        maxVisits: env.RC_WORKFLOW_MAX_VISITS,
        maxParallel: env.RC_WORKFLOW_MAX_PARALLEL,
        maxIterations: WORKFLOW_MAX_ITERATIONS,
        holdForMs: env.RC_WORKFLOW_HOLD_FOR_MS,
      },
      maxWatchers: env.RC_WORKFLOW_MAX_WATCHERS,
      held: { max: env.RC_WORKFLOW_HELD_MAX, ttlMs: env.RC_WORKFLOW_HELD_TTL },
      imports: {
        fileBytes: env.RC_WORKFLOW_IMPORT_MAX_FILE_BYTES,
        entries: env.RC_WORKFLOW_IMPORT_MAX_ENTRIES,
        zipBytes: env.RC_WORKFLOW_IMPORT_MAX_ZIP_BYTES,
        unzippedBytes: env.RC_WORKFLOW_IMPORT_MAX_UNZIPPED_BYTES,
        aliases: env.RC_WORKFLOW_IMPORT_MAX_ALIASES,
      },
      runExports: {
        runs: env.RC_WORKFLOW_RUN_EXPORT_MAX_RUNS,
        bytes: env.RC_WORKFLOW_RUN_EXPORT_MAX_BYTES,
      },
      runImports: {
        uploadBytes: env.RC_WORKFLOW_RUN_IMPORT_MAX_UPLOAD_BYTES,
        entryBytes: env.RC_WORKFLOW_RUN_IMPORT_MAX_ENTRY_BYTES,
        unzippedBytes: env.RC_WORKFLOW_RUN_IMPORT_MAX_UNZIPPED_BYTES,
        entries: env.RC_WORKFLOW_RUN_IMPORT_MAX_ENTRIES,
        ratio: env.RC_WORKFLOW_RUN_IMPORT_MAX_RATIO,
        logBytes: env.RC_WORKFLOW_RUN_LOG_MAX_BYTES,
      },
      scheduleTickMs: env.RC_WORKFLOW_SCHEDULE_TICK_MS,
    },
    decision: {
      reminderStepsMs: env.RC_DECISION_REMINDERS,
      tickMs: env.RC_DECISION_TICK_MS,
    },
    push: {
      endpoint: env.RC_PUSH_ENDPOINT,
      credentialsFile: resolve(env.RC_PUSH_CREDENTIALS_FILE),
      scope: env.RC_PUSH_SCOPE,
    },
    mcp: {
      secretKeyFile: resolve(env.RC_MCP_SECRET_KEY_FILE),
    },
    mail: mailConfigOf(env),
    webhook: {
      timeoutMs: env.RC_WEBHOOK_TIMEOUT_MS,
      maxResponseBytes: env.RC_WEBHOOK_MAX_RESPONSE_BYTES,
    },
    audit: {
      retentionDays: env.RC_AUDIT_RETENTION_DAYS,
      purgeIntervalMs:
        env.RC_AUDIT_PURGE_INTERVAL_MS === 'off' ? null : env.RC_AUDIT_PURGE_INTERVAL_MS,
    },
    usage: {
      retentionDays: env.RC_USAGE_RETENTION_DAYS,
    },
    checkpoints: {
      directory: resolve(env.RC_CHECKPOINT_DIR),
      maxFileBytes: env.RC_CHECKPOINT_MAX_FILE_BYTES,
      maxStoreBytes: env.RC_CHECKPOINT_MAX_STORE_BYTES,
    },
    files: {
      treeEntries: env.RC_FILES_TREE_MAX_ENTRIES,
      largeFileBytes: env.RC_FILES_LARGE_FILE_BYTES,
      maxEditBytes: env.RC_FILES_MAX_EDIT_BYTES,
      copyEntries: env.RC_FILES_COPY_MAX_ENTRIES,
      copyBytes: env.RC_FILES_COPY_MAX_BYTES,
      deleteCountCap: env.RC_FILES_DELETE_COUNT_CAP,
      requestBodyBytes: 2 * env.RC_FILES_MAX_EDIT_BYTES + REQUEST_ENVELOPE_BYTES,
      watch: {
        windowMs: env.RC_FILES_WATCH_WINDOW_MS,
        maxChangesPerEvent: env.RC_FILES_WATCH_MAX_CHANGES,
        maxPerConnection: env.RC_FILES_WATCH_MAX_PER_CONNECTION,
        maxBufferedBytes: env.RC_FILES_WATCH_MAX_BUFFERED_BYTES,
      },
      transfer: {
        downloadMaxBytes: env.RC_FILES_DOWNLOAD_MAX_BYTES,
        archiveMaxEntries: env.RC_FILES_ARCHIVE_MAX_ENTRIES,
        uploadMaxBytes: env.RC_FILES_UPLOAD_MAX_BYTES,
        uploadMaxEntries: env.RC_FILES_UPLOAD_MAX_ENTRIES,
        uploadMaxTotalBytes: env.RC_FILES_UPLOAD_MAX_TOTAL_BYTES,
      },
      history: {
        directory: resolve(env.RC_FILES_HISTORY_DIR),
        maxFileBytes: env.RC_FILES_HISTORY_MAX_FILE_BYTES,
        maxPerFile: env.RC_FILES_HISTORY_MAX_PER_FILE,
        maxStoreBytes: env.RC_FILES_HISTORY_MAX_STORE_BYTES,
        retentionDays: env.RC_FILES_HISTORY_RETENTION_DAYS,
        maxBatchEntries: env.RC_FILES_HISTORY_MAX_BATCH_ENTRIES,
      },
    },
    search: searchConfigOf(env),
    transcript: {
      activeWindowMs: env.RC_TRANSCRIPT_ACTIVE_WINDOW_SECONDS * 1_000,
      toolResultMaxBytes: env.RC_TRANSCRIPT_TOOL_RESULT_MAX_BYTES,
      imageMaxBytes: env.RC_TRANSCRIPT_IMAGE_MAX_BYTES,
      follow: {
        activeMs: env.RC_TRANSCRIPT_FOLLOW_ACTIVE_MS,
        idleMs: env.RC_TRANSCRIPT_FOLLOW_IDLE_MS,
        maxPerConnection: env.RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION,
        max: env.RC_TRANSCRIPT_FOLLOW_MAX,
      },
    },
    composer: {
      attachments: {
        maxBytes: env.RC_ATTACHMENT_MAX_BYTES,
        ttlMs: env.RC_ATTACHMENT_TTL_SECONDS * 1_000,
        memoryBytes: env.RC_ATTACHMENT_MEMORY_BYTES,
      },
      context: {
        contextWarnFraction: env.RC_CONTEXT_WARN_PERCENT / 100,
        draftWindowTokens: env.RC_CONTEXT_DRAFT_WINDOW_TOKENS,
        contextMaxBytes: env.RC_CONTEXT_MAX_BYTES,
      },
    },
    oidc: {
      issuers: [env.OIDC_ISSUER, ...env.OIDC_ADDITIONAL_ISSUERS],
      audience: env.OIDC_AUDIENCE,
      webClientId: env.OIDC_CLIENT_ID_WEB,
      mobileClientId: env.OIDC_CLIENT_ID_MOBILE,
      scopes: env.OIDC_SCOPES,
    },
    devices: devicesConfigOf(env),
    diagnostics: diagnosticsConfigOf(env),
    terminal: {
      stepUpWindowMs: env.RC_TERMINAL_STEP_UP_WINDOW_MS,
      limits: {
        maxPerUser: env.RC_TERMINAL_MAX_PER_USER,
        maxConcurrent: env.RC_TERMINAL_MAX_CONCURRENT,
      },
      scrollbackLines: env.RC_TERMINAL_SCROLLBACK_LINES,
      idleTtlMs: env.RC_TERMINAL_IDLE_TTL_MS,
      detachGraceMs: env.RC_TERMINAL_DETACH_GRACE_MS,
    },
  };
}

/** The logs and diagnostics (plan 18): what each variable means when it is absent, said once. */
function diagnosticsConfigOf(env: z.infer<typeof environmentSchema>): AppConfig['diagnostics'] {
  return {
    operators: (env.RC_OPERATOR_SUBS ?? '').split(',').filter((subject) => subject !== ''),
    bufferBytes: env.RC_LOG_BUFFER_BYTES ?? LOG_BUFFER_DEFAULT_BYTES,
    follow: logFollowOf(env),
    levelElevatedWarnMinutes:
      env.RC_LOG_LEVEL_ELEVATED_WARN_MINUTES ?? LOG_LEVEL_ELEVATED_WARN_DEFAULT_MINUTES,
  };
}

/** The ceilings of the live follows of the log, with the defaults of whichever is absent (D-27). */
function logFollowOf(env: {
  readonly RC_LOG_FOLLOW_MAX_PER_CONNECTION?: number | undefined;
  readonly RC_LOG_FOLLOW_MAX?: number | undefined;
}): AppConfig['diagnostics']['follow'] {
  return {
    maxPerConnection: env.RC_LOG_FOLLOW_MAX_PER_CONNECTION ?? LOG_FOLLOW_DEFAULT_PER_CONNECTION,
    max: env.RC_LOG_FOLLOW_MAX ?? LOG_FOLLOW_DEFAULT_MAX,
  };
}

/**
 * The devices' configuration (plan 17): what each variable means when it is absent is the plan's
 * decision, said here once — five minutes, thirty days, and never (D-09, D-12).
 */
function devicesConfigOf(env: z.infer<typeof environmentSchema>): AppConfig['devices'] {
  const revokeDays = env.RC_DEVICE_INACTIVE_REVOKE_DAYS;

  return {
    approvalStepUpWindowMs:
      env.RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS ?? DEVICE_APPROVAL_STEP_UP_WINDOW_DEFAULT_MS,
    inactiveAfterMs:
      (env.RC_DEVICE_INACTIVE_AFTER_DAYS ?? DEVICE_INACTIVE_AFTER_DEFAULT_DAYS) * DAY_MS,
    inactiveRevokeAfterMs: revokeDays === undefined ? null : revokeDays * DAY_MS,
  };
}

/**
 * The variables `pnpm db` reads — validated by the same schema as the boot, and no others.
 *
 * Purging old rows needs a database and a window, not a push endpoint; demanding the backend's
 * whole environment would make the command fail for the wrong reason, and exactly when the backend
 * is down ([D-22](../../../../docs/plans/03-rules-and-audit/decisions.md)).
 */
const databaseEnvironmentSchema = environmentSchema.pick({
  LOG_LEVEL: true,
  DATABASE_URL: true,
  RC_AUDIT_RETENTION_DAYS: true,
});

/** The shape the database command accepts, before validation. */
export type RawDatabaseEnvironment = Pick<
  RawEnvironment,
  keyof z.infer<typeof databaseEnvironmentSchema>
>;

/** What the database command is configured with. */
export interface DatabaseConfig {
  readonly logLevel: string;
  readonly databaseUrl: string;
  readonly audit: { readonly retentionDays: number };
}

/**
 * Validates what `pnpm db` needs, or refuses to produce a configuration.
 *
 * @throws {import('@remote-claude/config').ConfigurationError} listing every problem at once
 */
export function loadDatabaseConfig(source: RawDatabaseEnvironment): DatabaseConfig {
  const env = parseEnvironment(databaseEnvironmentSchema, source);

  return {
    logLevel: env.LOG_LEVEL,
    databaseUrl: env.DATABASE_URL,
    audit: { retentionDays: env.RC_AUDIT_RETENTION_DAYS },
  };
}

/** DI token of the validated configuration. */
export const APP_CONFIG = Symbol('AppConfig');
