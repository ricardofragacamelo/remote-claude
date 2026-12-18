import type { FileReason, SettingApply } from '@domain/installation-settings';

/**
 * One variable of the core, in the order and the group of `.env.example` (ADR-033). The variables
 * only one engine reads are declared by that engine's extension, beside its schema.
 *
 * A new variable enters here, in the same place as in `.env.example`, with its class — see
 * docs/architecture/shared/14-installation-settings.md#criar-uma-variável-nova.
 */
export interface CatalogLine {
  readonly key: string;
  readonly group: string;
  readonly apply: SettingApply;
  readonly fileReason: FileReason | null;
  readonly secret: boolean;
}

/** The variables the environment alone sets, and why. */
const FILE_ONLY: Readonly<Record<string, FileReason>> = {
  RC_POSTGRES_PORT: 'database',
  RC_KEYCLOAK_PORT: 'stack',
  RC_KEYCLOAK_ADMIN: 'stack',
  RC_KEYCLOAK_ADMIN_PASSWORD: 'stack',
  RC_BACKEND_PORT: 'stack',
  RC_WEB_PORT: 'stack',
  RC_POSTGRES_USER: 'database',
  RC_POSTGRES_PASSWORD: 'database',
  RC_POSTGRES_DB: 'database',
  DATABASE_URL: 'database',
  OIDC_ISSUER: 'stack',
  OIDC_ADDITIONAL_ISSUERS: 'stack',
  OIDC_CLIENT_ID_WEB: 'stack',
  RC_INTERNAL_URL: 'stack',
  RC_EXTERNAL_URL: 'stack',
  RC_LAN_ADDRESS: 'stack',
  RC_PUBLIC_URL: 'stack',
  NODE_ENV: 'stack',
  RC_WORKSPACE_ALLOWLIST_FILE: 'stack',
  RC_PID_FILE: 'stack',
  RC_PERMISSION_RULE_REMINDER_INTERVAL_MS: 'unread',
  // Plan 37 declares its variables before their readers (plan 37, D-27): each one leaves this list,
  // with its schema and its class, in the phase that reads it — the mail's in F1, the webhook's in
  // F2, the schedule's in F3.
  RC_WORKFLOW_SCHEDULE_TICK_MS: 'unread',
  RC_MAIL_SMTP_HOST: 'unread',
  RC_MAIL_SMTP_PORT: 'unread',
  RC_MAIL_SMTP_SECURITY: 'unread',
  RC_MAIL_SMTP_USER: 'unread',
  RC_MAIL_SMTP_PASSWORD_FILE: 'unread',
  RC_MAIL_FROM: 'unread',
  RC_WEBHOOK_TIMEOUT_MS: 'unread',
  RC_WEBHOOK_MAX_RESPONSE_BYTES: 'unread',
  RC_OPERATOR_SUBS: 'authority',
};

/** The variables whose value never leaves the backend. */
const SECRET: ReadonlySet<string> = new Set([
  'RC_KEYCLOAK_ADMIN_PASSWORD',
  'RC_POSTGRES_PASSWORD',
  'DATABASE_URL',
]);

/**
 * A variable that takes effect at once: each of its readers reads the value in force (ADR-033).
 * Every other one of the core takes effect at the next boot, unless the environment alone sets it.
 */
interface Runtime {
  readonly runtime: string;
}

const runtime = (key: string): Runtime => ({ runtime: key });

/** Every variable of the core, by group, in the order of `.env.example`. */
const GROUPS: readonly (readonly [string, readonly (string | Runtime)[]])[] = [
  [
    'portsOfTheLocalStack',
    [
      'RC_POSTGRES_PORT',
      'RC_KEYCLOAK_PORT',
      'RC_KEYCLOAK_ADMIN',
      'RC_KEYCLOAK_ADMIN_PASSWORD',
      'RC_BACKEND_PORT',
      'RC_WEB_PORT',
    ],
  ],
  ['postgresql', ['RC_POSTGRES_USER', 'RC_POSTGRES_PASSWORD', 'RC_POSTGRES_DB', 'DATABASE_URL']],
  [
    'openidConnect',
    [
      'OIDC_ISSUER',
      'OIDC_ADDITIONAL_ISSUERS',
      'OIDC_AUDIENCE',
      'OIDC_CLIENT_ID_WEB',
      'OIDC_CLIENT_ID_MOBILE',
      'RC_INTERNAL_URL',
      'RC_EXTERNAL_URL',
      'RC_LAN_ADDRESS',
      'OIDC_SCOPES',
    ],
  ],
  ['publicOrigin', ['RC_PUBLIC_URL']],
  ['runtime', ['NODE_ENV', runtime('LOG_LEVEL')]],
  ['workspaces', ['RC_WORKSPACE_ALLOWLIST_FILE', 'RC_PID_FILE']],
  [
    'terminal',
    [
      runtime('RC_TERMINAL_STEP_UP_WINDOW_MS'),
      runtime('RC_TERMINAL_MAX_PER_USER'),
      runtime('RC_TERMINAL_MAX_CONCURRENT'),
      runtime('RC_TERMINAL_SCROLLBACK_LINES'),
      runtime('RC_TERMINAL_IDLE_TTL_MS'),
      runtime('RC_TERMINAL_DETACH_GRACE_MS'),
    ],
  ],
  [
    'sessions',
    [
      runtime('RC_SESSION_MAX_CONCURRENT'),
      runtime('RC_SESSION_MIN_CONCURRENT'),
      runtime('RC_SESSION_MEMORY_FRACTION'),
      runtime('RC_SESSION_MEMORY_MB'),
      runtime('RC_SESSION_IDLE_TTL_MS'),
      runtime('RC_SESSION_MAX_TURNS'),
      runtime('RC_SESSION_MAX_BUDGET_USD'),
      runtime('RC_SESSION_AUTO_COMPACT_ENABLED'),
      runtime('RC_SESSION_AUTO_COMPACT_WINDOW'),
      'RC_ENGINES_ENABLED',
      'RC_ENGINE_DEFAULT',
      'RC_SESSION_DEFAULT_PERMISSION_MODE',
    ],
  ],
  [
    'websocketLimits',
    [
      runtime('RC_WS_MAX_FRAMES_PER_SECOND'),
      runtime('RC_WS_MAX_FRAME_BYTES'),
      runtime('RC_WS_MAX_ATTACHED_SESSIONS'),
      'RC_TRUSTED_PROXIES',
      'RC_DECISION_REMINDERS',
      'RC_DECISION_TICK_MS',
    ],
  ],
  [
    'workflows',
    [
      runtime('RC_WORKFLOW_MAX_DEPTH'),
      runtime('RC_WORKFLOW_MAX_RUNS_PER_HOUR'),
      runtime('RC_WORKFLOW_MAX_TIMEOUT'),
      runtime('RC_WORKFLOW_MAX_COST_USD'),
      runtime('RC_WORKFLOW_MAX_SESSIONS'),
      runtime('RC_WORKFLOW_CLAIM_TIMEOUT_MS'),
      runtime('RC_WORKFLOW_MAX_RESPONDERS'),
      runtime('RC_WORKFLOW_MAX_VISITS'),
      runtime('RC_WORKFLOW_MAX_PARALLEL'),
      runtime('RC_WORKFLOW_HOLD_FOR_MS'),
      'RC_WORKFLOW_MAX_WATCHERS',
      runtime('RC_WORKFLOW_HELD_MAX'),
      runtime('RC_WORKFLOW_HELD_TTL'),
      runtime('RC_WORKFLOW_IMPORT_MAX_FILE_BYTES'),
      runtime('RC_WORKFLOW_IMPORT_MAX_ENTRIES'),
      runtime('RC_WORKFLOW_IMPORT_MAX_ZIP_BYTES'),
      runtime('RC_WORKFLOW_IMPORT_MAX_UNZIPPED_BYTES'),
      runtime('RC_WORKFLOW_IMPORT_MAX_ALIASES'),
      runtime('RC_WORKFLOW_RUN_EXPORT_MAX_RUNS'),
      runtime('RC_WORKFLOW_RUN_EXPORT_MAX_BYTES'),
      runtime('RC_WORKFLOW_RUN_IMPORT_MAX_UPLOAD_BYTES'),
      runtime('RC_WORKFLOW_RUN_IMPORT_MAX_ENTRY_BYTES'),
      runtime('RC_WORKFLOW_RUN_IMPORT_MAX_UNZIPPED_BYTES'),
      runtime('RC_WORKFLOW_RUN_IMPORT_MAX_ENTRIES'),
      runtime('RC_WORKFLOW_RUN_IMPORT_MAX_RATIO'),
      runtime('RC_WORKFLOW_RUN_LOG_MAX_BYTES'),
      'RC_WORKFLOW_SCHEDULE_TICK_MS',
    ],
  ],
  [
    'permission',
    [
      runtime('RC_PERMISSION_TIMEOUT_MS'),
      runtime('RC_QUESTION_TIMEOUT_MS'),
      runtime('RC_PERMISSION_EXTENSION_MS'),
      runtime('RC_PERMISSION_MAX_EXTENSIONS'),
      runtime('RC_PERMISSION_RULE_LIFETIME_MS'),
      runtime('RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS'),
      runtime('RC_PERMISSION_RULE_MAX_LIFETIME_MS'),
      runtime('RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS'),
      runtime('RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS'),
      runtime('RC_PERMISSION_RULE_RESTORE_WINDOW_MS'),
      'RC_PERMISSION_RULE_REMINDER_INTERVAL_MS',
    ],
  ],
  ['auditTrailRetention', [runtime('RC_AUDIT_RETENTION_DAYS'), 'RC_AUDIT_PURGE_INTERVAL_MS']],
  ['usageAndCost', [runtime('RC_USAGE_RETENTION_DAYS')]],
  [
    'pushNotifications',
    ['RC_PUSH_ENDPOINT', 'RC_PUSH_CREDENTIALS_FILE', 'RC_PUSH_SCOPE', 'RC_MCP_SECRET_KEY_FILE'],
  ],
  [
    'emailAndWebhooks',
    [
      'RC_MAIL_SMTP_HOST',
      'RC_MAIL_SMTP_PORT',
      'RC_MAIL_SMTP_SECURITY',
      'RC_MAIL_SMTP_USER',
      'RC_MAIL_SMTP_PASSWORD_FILE',
      'RC_MAIL_FROM',
      'RC_WEBHOOK_TIMEOUT_MS',
      'RC_WEBHOOK_MAX_RESPONSE_BYTES',
    ],
  ],
  [
    'devices',
    [
      'RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS',
      'RC_DEVICE_INACTIVE_AFTER_DAYS',
      'RC_DEVICE_INACTIVE_REVOKE_DAYS',
    ],
  ],
  [
    'logsAndDiagnostics',
    [
      'RC_OPERATOR_SUBS',
      'RC_LOG_BUFFER_BYTES',
      'RC_LOG_FOLLOW_MAX_PER_CONNECTION',
      'RC_LOG_FOLLOW_MAX',
      'RC_LOG_LEVEL_ELEVATED_WARN_MINUTES',
    ],
  ],
  [
    'undoSnapshots',
    ['RC_CHECKPOINT_DIR', 'RC_CHECKPOINT_MAX_FILE_BYTES', 'RC_CHECKPOINT_MAX_STORE_BYTES'],
  ],
  [
    'explorerAndEditor',
    [
      'RC_FILES_TREE_MAX_ENTRIES',
      'RC_FILES_LARGE_FILE_BYTES',
      'RC_FILES_MAX_EDIT_BYTES',
      'RC_FILES_COPY_MAX_ENTRIES',
      'RC_FILES_COPY_MAX_BYTES',
      'RC_FILES_DELETE_COUNT_CAP',
      'RC_FILES_WATCH_WINDOW_MS',
      'RC_FILES_WATCH_MAX_CHANGES',
      'RC_FILES_WATCH_MAX_PER_CONNECTION',
      'RC_FILES_WATCH_MAX_BUFFERED_BYTES',
    ],
  ],
  [
    'previewsAndTransfer',
    [
      'RC_FILES_DOWNLOAD_MAX_BYTES',
      'RC_FILES_ARCHIVE_MAX_ENTRIES',
      'RC_FILES_UPLOAD_MAX_BYTES',
      'RC_FILES_UPLOAD_MAX_ENTRIES',
      'RC_FILES_UPLOAD_MAX_TOTAL_BYTES',
    ],
  ],
  [
    'localHistory',
    [
      'RC_FILES_HISTORY_DIR',
      'RC_FILES_HISTORY_MAX_FILE_BYTES',
      'RC_FILES_HISTORY_MAX_PER_FILE',
      'RC_FILES_HISTORY_MAX_STORE_BYTES',
      'RC_FILES_HISTORY_RETENTION_DAYS',
      'RC_FILES_HISTORY_MAX_BATCH_ENTRIES',
    ],
  ],
  [
    'search',
    [
      'RC_RIPGREP_PATH',
      'RC_SEARCH_MAX_MATCHES',
      'RC_SEARCH_LOCATE_MAX_FILES',
      'RC_SEARCH_LOCATE_DEFAULT_RESULTS',
      'RC_SEARCH_LOCATE_MAX_RESULTS',
      'RC_SEARCH_LOCATE_CACHE_TTL_MS',
      'RC_SEARCH_PREVIEW_CONTEXT_CHARS',
      'RC_SEARCH_MAX_FILE_BYTES',
      'RC_SEARCH_MULTILINE_MAX_FILE_BYTES',
      'RC_SEARCH_MAX_CONCURRENT_PER_USER',
      'RC_SEARCH_TIMEOUT_MS',
      'RC_SEARCH_REPLACE_MAX_FILES',
      'RC_SEARCH_PROCESS_MAX_BYTES',
      'RC_TRANSCRIPT_ACTIVE_WINDOW_SECONDS',
      'RC_TRANSCRIPT_TOOL_RESULT_MAX_BYTES',
      'RC_TRANSCRIPT_IMAGE_MAX_BYTES',
      'RC_TRANSCRIPT_FOLLOW_ACTIVE_MS',
      'RC_TRANSCRIPT_FOLLOW_IDLE_MS',
      'RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION',
      'RC_TRANSCRIPT_FOLLOW_MAX',
      'RC_ATTACHMENT_MAX_BYTES',
      'RC_ATTACHMENT_TTL_SECONDS',
      'RC_ATTACHMENT_MEMORY_BYTES',
      'RC_CONTEXT_WARN_PERCENT',
      'RC_CONTEXT_DRAFT_WINDOW_TOKENS',
      'RC_CONTEXT_MAX_BYTES',
    ],
  ],
];

function lineOf(group: string, entry: string | Runtime): CatalogLine {
  const key = typeof entry === 'string' ? entry : entry.runtime;
  const fileReason = FILE_ONLY[key] ?? null;
  const apply = typeof entry === 'string' ? 'restart' : 'runtime';
  return {
    key,
    group,
    apply: fileReason === null ? apply : 'file',
    fileReason,
    secret: SECRET.has(key),
  };
}

/** The core's variables, in order. */
export const CORE_CATALOG: readonly CatalogLine[] = GROUPS.flatMap(([group, keys]) =>
  keys.map((entry) => lineOf(group, entry)),
);
