import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { ConfigurationError } from '@remote-claude/config';
import {
  AUDIT_PURGE_MIN_INTERVAL_MS,
  RULE_DENY_LIFETIME_CEILING_MS,
  RULE_LIFETIME_CEILING_MS,
  RULE_RESTORE_WINDOW_CEILING_MS,
  SESSION_IDLE_TTL_FLOOR_MS,
  TERMINAL_DETACH_GRACE_CEILING_MS,
  TERMINAL_DETACH_GRACE_FLOOR_MS,
  TERMINAL_IDLE_TTL_CEILING_MS,
  TERMINAL_IDLE_TTL_FLOOR_MS,
  TERMINAL_SCROLLBACK_LINES_CEILING,
  TERMINAL_SCROLLBACK_LINES_FLOOR,
  TERMINAL_STEP_UP_WINDOW_CEILING_MS,
  TERMINAL_STEP_UP_WINDOW_FLOOR_MS,
  DEVICE_APPROVAL_STEP_UP_WINDOW_CEILING_MS,
  DEVICE_APPROVAL_STEP_UP_WINDOW_DEFAULT_MS,
  DEVICE_APPROVAL_STEP_UP_WINDOW_FLOOR_MS,
  DEVICE_INACTIVE_REVOKE_FLOOR_DAYS,
  loadConfig,
  loadDatabaseConfig,
} from '@infra/config/environment';
import type { RawEnvironment } from '@infra/config/environment';
import { claudeEnvironment, loadClaudeSettings } from '@infra/modules/engines/claude.environment';

const complete: RawEnvironment = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'debug',
  RC_BACKEND_PORT: '3000',
  RC_WEB_PORT: '5173',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  OIDC_ISSUER: 'http://localhost:8180/realms/remote-claude',
  OIDC_ADDITIONAL_ISSUERS: '',
  RC_TRUSTED_PROXIES: '',
  RC_DECISION_REMINDERS: '30m,2h,8h',
  RC_DECISION_TICK_MS: '60000',
  RC_WORKFLOW_MAX_DEPTH: '5',
  RC_WORKFLOW_MAX_RUNS_PER_HOUR: '60',
  RC_WORKFLOW_MAX_TIMEOUT: '48h',
  RC_WORKFLOW_MAX_COST_USD: '',
  RC_WORKFLOW_MAX_SESSIONS: '200',
  RC_WORKFLOW_CLAIM_TIMEOUT_MS: '2000',
  RC_WORKFLOW_MAX_RESPONDERS: '2',
  RC_WORKFLOW_MAX_VISITS: '10',
  RC_WORKFLOW_HOLD_FOR_MS: '600000',
  RC_WORKFLOW_MAX_PARALLEL: '10',
  RC_WORKFLOW_MAX_WATCHERS: '20',
  RC_WORKFLOW_HELD_MAX: '20',
  RC_WORKFLOW_HELD_TTL: '24h',
  RC_WORKFLOW_IMPORT_MAX_FILE_BYTES: '262144',
  RC_WORKFLOW_IMPORT_MAX_ENTRIES: '100',
  RC_WORKFLOW_IMPORT_MAX_ZIP_BYTES: '2097152',
  RC_WORKFLOW_IMPORT_MAX_UNZIPPED_BYTES: '8388608',
  RC_WORKFLOW_IMPORT_MAX_ALIASES: '1000',
  RC_WORKFLOW_RUN_EXPORT_MAX_RUNS: '200',
  RC_WORKFLOW_RUN_EXPORT_MAX_BYTES: '536870912',
  RC_WORKFLOW_RUN_IMPORT_MAX_UPLOAD_BYTES: '67108864',
  RC_WORKFLOW_RUN_IMPORT_MAX_ENTRY_BYTES: '33554432',
  RC_WORKFLOW_RUN_IMPORT_MAX_UNZIPPED_BYTES: '268435456',
  RC_WORKFLOW_RUN_IMPORT_MAX_ENTRIES: '2000',
  RC_WORKFLOW_RUN_IMPORT_MAX_RATIO: '100',
  RC_WORKFLOW_RUN_LOG_MAX_BYTES: '2097152',
  RC_WORKFLOW_SCHEDULE_TICK_MS: '30000',
  OIDC_AUDIENCE: 'https://api.remote-claude.local',
  OIDC_CLIENT_ID_WEB: 'remote-claude-web',
  OIDC_CLIENT_ID_MOBILE: 'remote-claude-mobile',
  OIDC_SCOPES: 'openid profile email offline_access',
  RC_WORKSPACE_ALLOWLIST_FILE: '/etc/remote-claude/workspaces.yaml',
  RC_PID_FILE: 'off',
  RC_TERMINAL_STEP_UP_WINDOW_MS: '300000',
  RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS: '300000',
  RC_DEVICE_INACTIVE_AFTER_DAYS: '30',
  RC_DEVICE_INACTIVE_REVOKE_DAYS: '',
  RC_OPERATOR_SUBS: '',
  RC_LOG_BUFFER_BYTES: '',
  RC_LOG_FOLLOW_MAX_PER_CONNECTION: '',
  RC_LOG_FOLLOW_MAX: '',
  RC_LOG_LEVEL_ELEVATED_WARN_MINUTES: '',
  RC_TERMINAL_MAX_PER_USER: '5',
  RC_TERMINAL_MAX_CONCURRENT: '20',
  RC_TERMINAL_SCROLLBACK_LINES: '1000',
  RC_TERMINAL_IDLE_TTL_MS: '1800000',
  RC_TERMINAL_DETACH_GRACE_MS: '60000',
  RC_SESSION_MAX_CONCURRENT: '10',
  RC_SESSION_MIN_CONCURRENT: '1',
  RC_SESSION_MEMORY_FRACTION: '0.5',
  RC_SESSION_MEMORY_MB: '256',
  RC_SESSION_IDLE_TTL_MS: '1800000',
  RC_WS_MAX_FRAMES_PER_SECOND: '20',
  RC_WS_MAX_FRAME_BYTES: '65536',
  RC_WS_MAX_ATTACHED_SESSIONS: '16',
  RC_SESSION_MAX_TURNS: '100',
  RC_SESSION_MAX_BUDGET_USD: '10',
  RC_SESSION_AUTO_COMPACT_ENABLED: 'true',
  RC_SESSION_AUTO_COMPACT_WINDOW: '0',
  RC_MODEL_CHECK_MAX_BUDGET_USD: '0.05',
  RC_SESSION_DEFAULT_MODEL: 'claude-sonnet-5',
  RC_PLUGIN_DOWNLOAD_DIR: '/var/lib/remote-claude/claude-plugins',
  RC_SKILLS_PLUGIN_DIR: '/var/lib/remote-claude/claude-skills-plugins',
  RC_ENGINES_ENABLED: '',
  RC_ENGINE_DEFAULT: '',
  RC_SESSION_DEFAULT_PERMISSION_MODE: 'ask',
  RC_PERMISSION_TIMEOUT_MS: '120000',
  RC_QUESTION_TIMEOUT_MS: '600000',
  RC_PERMISSION_EXTENSION_MS: '120000',
  RC_PERMISSION_MAX_EXTENSIONS: '3',
  RC_PERMISSION_RULE_LIFETIME_MS: '28800000',
  RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS: '7776000000',
  RC_PERMISSION_RULE_MAX_LIFETIME_MS: '7776000000',
  RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS: '31536000000',
  RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS: '157680000000',
  RC_PERMISSION_RULE_RESTORE_WINDOW_MS: '600000',
  RC_PUSH_ENDPOINT: 'https://push.example.test/v1/messages:send',
  RC_PUSH_CREDENTIALS_FILE: '/etc/remote-claude/push.json',
  RC_PUSH_SCOPE: 'https://push.example.test/auth/messaging',
  RC_MCP_SECRET_KEY_FILE: '/etc/remote-claude/mcp-secret.key',
  RC_MAIL_SMTP_HOST: '',
  RC_MAIL_SMTP_PORT: '587',
  RC_MAIL_SMTP_SECURITY: 'starttls',
  RC_MAIL_SMTP_USER: '',
  RC_MAIL_SMTP_PASSWORD_FILE: '',
  RC_MAIL_FROM: '',
  RC_WEBHOOK_TIMEOUT_MS: '10000',
  RC_WEBHOOK_MAX_RESPONSE_BYTES: '1048576',
  RC_CHECKPOINT_DIR: '/var/lib/remote-claude/checkpoints',
  RC_CHECKPOINT_MAX_FILE_BYTES: '5242880',
  RC_CHECKPOINT_MAX_STORE_BYTES: '524288000',
  RC_AUDIT_RETENTION_DAYS: '90',
  RC_AUDIT_PURGE_INTERVAL_MS: '86400000',
  RC_USAGE_RETENTION_DAYS: '',
  RC_FILES_TREE_MAX_ENTRIES: '5000',
  RC_FILES_LARGE_FILE_BYTES: '1048576',
  RC_FILES_MAX_EDIT_BYTES: '10485760',
  RC_FILES_COPY_MAX_ENTRIES: '10000',
  RC_FILES_COPY_MAX_BYTES: '104857600',
  RC_FILES_DELETE_COUNT_CAP: '10000',
  RC_FILES_WATCH_WINDOW_MS: '200',
  RC_FILES_WATCH_MAX_CHANGES: '500',
  RC_FILES_WATCH_MAX_PER_CONNECTION: '16',
  RC_FILES_WATCH_MAX_BUFFERED_BYTES: '1048576',
  RC_FILES_DOWNLOAD_MAX_BYTES: '209715200',
  RC_FILES_ARCHIVE_MAX_ENTRIES: '10000',
  RC_FILES_UPLOAD_MAX_BYTES: '104857600',
  RC_FILES_UPLOAD_MAX_ENTRIES: '1000',
  RC_FILES_UPLOAD_MAX_TOTAL_BYTES: '524288000',
  RC_FILES_HISTORY_DIR: '/var/lib/remote-claude/file-history',
  RC_FILES_HISTORY_MAX_FILE_BYTES: '10485760',
  RC_FILES_HISTORY_MAX_PER_FILE: '50',
  RC_FILES_HISTORY_MAX_STORE_BYTES: '536870912',
  RC_FILES_HISTORY_RETENTION_DAYS: '30',
  RC_FILES_HISTORY_MAX_BATCH_ENTRIES: '1000',
  RC_RIPGREP_PATH: undefined,
  RC_SEARCH_MAX_MATCHES: '20000',
  RC_SEARCH_LOCATE_MAX_FILES: '200000',
  RC_SEARCH_LOCATE_DEFAULT_RESULTS: '50',
  RC_SEARCH_LOCATE_MAX_RESULTS: '200',
  RC_SEARCH_PREVIEW_CONTEXT_CHARS: '250',
  RC_SEARCH_MAX_FILE_BYTES: '20971520',
  RC_SEARCH_MULTILINE_MAX_FILE_BYTES: '5242880',
  RC_SEARCH_MAX_CONCURRENT_PER_USER: '2',
  RC_SEARCH_TIMEOUT_MS: '15000',
  RC_SEARCH_REPLACE_MAX_FILES: '1000',
  RC_SEARCH_PROCESS_MAX_BYTES: '104857600',
  RC_SEARCH_LOCATE_CACHE_TTL_MS: '10000',
  RC_TRANSCRIPT_ACTIVE_WINDOW_SECONDS: '120',
  RC_ATTACHMENT_MAX_BYTES: '5242880',
  RC_ATTACHMENT_TTL_SECONDS: '3600',
  RC_ATTACHMENT_MEMORY_BYTES: '67108864',
  RC_CONTEXT_WARN_PERCENT: '25',
  RC_CONTEXT_DRAFT_WINDOW_TOKENS: '200000',
  RC_CONTEXT_MAX_BYTES: '8388608',
  RC_TRANSCRIPT_TOOL_RESULT_MAX_BYTES: '262144',
  RC_TRANSCRIPT_IMAGE_MAX_BYTES: '10485760',
  RC_TRANSCRIPT_FOLLOW_ACTIVE_MS: '1000',
  RC_TRANSCRIPT_FOLLOW_IDLE_MS: '10000',
  RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION: '4',
  RC_TRANSCRIPT_FOLLOW_MAX: '16',
};

/** The complete environment, with one variable changed or removed. */
function withChange(change: Partial<RawEnvironment>): RawEnvironment {
  return { ...complete, ...change };
}

describe('loadConfig', () => {
  describe('the retention of usage — plan 16, B-12, D-07', () => {
    it('keeps 90 days when nothing is said, and what is said otherwise', () => {
      expect(loadConfig(complete, [claudeEnvironment]).usage.retentionDays).toBe(90);
      expect(
        loadConfig({ ...complete, RC_USAGE_RETENTION_DAYS: '400' }, [claudeEnvironment]).usage
          .retentionDays,
      ).toBe(400);
    });

    it.each(['0', '-1', '1.5', 'many'])('refuses %s days', (value) => {
      expect(() =>
        loadConfig({ ...complete, RC_USAGE_RETENTION_DAYS: value }, [claudeEnvironment]),
      ).toThrow();
    });
  });

  it('translates the environment into the vocabulary of the code', () => {
    const config = loadConfig(complete, [claudeEnvironment]);

    expect(config).toEqual({
      nodeEnv: 'test',
      logLevel: 'debug',
      port: 3000,
      webOrigin: 'http://localhost:5173',
      databaseUrl: 'postgresql://u:p@localhost:5432/db',
      decision: { reminderStepsMs: [1_800_000, 7_200_000, 28_800_000], tickMs: 60_000 },
      workspaceAllowlistFile: '/etc/remote-claude/workspaces.yaml',
      pidFile: null,
      session: {
        capacity: { floor: 1, ceiling: 10, memoryFraction: 0.5, perSessionBytes: 268_435_456 },
        idleTtlMs: 1_800_000,
        limits: {
          maxBudgetUsd: 10,
          maxTurns: 100,
          autoCompactEnabled: true,
          autoCompactWindow: 0,
        },
        defaults: { models: { claude: 'claude-sonnet-5' }, permissionMode: 'ask' },
      },
      engines: { enabled: [], default: null },
      websocket: {
        maxFramesPerSecond: 20,
        maxFrameBytes: 65_536,
        maxAttachedSessions: 16,
        trustedProxies: [],
      },
      workflow: {
        ceilings: {
          maxDepth: 5,
          maxRunsPerHour: 60,
          timeoutMs: 172_800_000,
          maxCostUsd: null,
          maxSessions: 200,
          maxVisits: 10,
          maxParallel: 10,
          maxIterations: 50,
          holdForMs: 600_000,
        },
        maxResponders: 2,
        maxWatchers: 20,
        held: { max: 20, ttlMs: 86_400_000 },
        imports: {
          fileBytes: 262_144,
          entries: 100,
          zipBytes: 2_097_152,
          unzippedBytes: 8_388_608,
          aliases: 1_000,
        },
        runExports: { runs: 200, bytes: 536_870_912 },
        runImports: {
          uploadBytes: 67_108_864,
          entryBytes: 33_554_432,
          unzippedBytes: 268_435_456,
          entries: 2_000,
          ratio: 100,
          logBytes: 2_097_152,
        },
        scheduleTickMs: 30_000,
      },
      permission: {
        timeoutMs: 120_000,
        questionTimeoutMs: 600_000,
        claimTimeoutMs: 2_000,
        workflowTimeoutMs: 172_800_000,
        extensionMs: 120_000,
        maxExtensions: 3,
        ruleLifetimeMs: 28_800_000,
        ruleDefaultLifetimeMs: 7_776_000_000,
        ruleMaxLifetimeMs: 7_776_000_000,
        ruleDenyDefaultLifetimeMs: 31_536_000_000,
        ruleDenyMaxLifetimeMs: 157_680_000_000,
        ruleRestoreWindowMs: 600_000,
      },
      push: {
        endpoint: 'https://push.example.test/v1/messages:send',
        credentialsFile: '/etc/remote-claude/push.json',
        scope: 'https://push.example.test/auth/messaging',
      },
      mcp: {
        secretKeyFile: '/etc/remote-claude/mcp-secret.key',
      },
      mail: { smtp: null },
      webhook: { timeoutMs: 10_000, maxResponseBytes: 1_048_576 },
      audit: { retentionDays: 90, purgeIntervalMs: 86_400_000 },
      usage: { retentionDays: 90 },
      checkpoints: {
        directory: '/var/lib/remote-claude/checkpoints',
        maxFileBytes: 5_242_880,
        maxStoreBytes: 524_288_000,
      },
      files: {
        treeEntries: 5_000,
        largeFileBytes: 1_048_576,
        maxEditBytes: 10_485_760,
        copyEntries: 10_000,
        copyBytes: 104_857_600,
        deleteCountCap: 10_000,
        // Twice the editing ceiling, and room for the folder, the path and the flags.
        requestBodyBytes: 2 * 10_485_760 + 64 * 1024,
        watch: {
          windowMs: 200,
          maxChangesPerEvent: 500,
          maxPerConnection: 16,
          maxBufferedBytes: 1_048_576,
        },
        transfer: {
          downloadMaxBytes: 209_715_200,
          archiveMaxEntries: 10_000,
          uploadMaxBytes: 104_857_600,
          uploadMaxEntries: 1_000,
          uploadMaxTotalBytes: 524_288_000,
        },
        history: {
          directory: '/var/lib/remote-claude/file-history',
          maxFileBytes: 10_485_760,
          maxPerFile: 50,
          maxStoreBytes: 536_870_912,
          retentionDays: 30,
          maxBatchEntries: 1_000,
        },
      },
      search: {
        ripgrepPathOverride: null,
        maxMatches: 20_000,
        locate: {
          maxFiles: 200_000,
          defaultResults: 50,
          maxResults: 200,
          cacheTtlMs: 10_000,
        },
        previewContextChars: 250,
        maxFileBytes: 20_971_520,
        multilineMaxFileBytes: 5_242_880,
        maxConcurrentPerUser: 2,
        timeoutMs: 15_000,
        replaceMaxFiles: 1_000,
        processMaxBytes: 104_857_600,
      },
      transcript: {
        activeWindowMs: 120_000,
        toolResultMaxBytes: 262_144,
        imageMaxBytes: 10_485_760,
        follow: { activeMs: 1_000, idleMs: 10_000, maxPerConnection: 4, max: 16 },
      },
      composer: {
        attachments: { maxBytes: 5_242_880, ttlMs: 3_600_000, memoryBytes: 67_108_864 },
        context: {
          contextWarnFraction: 0.25,
          draftWindowTokens: 200_000,
          contextMaxBytes: 8_388_608,
        },
      },
      oidc: {
        issuers: ['http://localhost:8180/realms/remote-claude'],
        audience: 'https://api.remote-claude.local',
        webClientId: 'remote-claude-web',
        mobileClientId: 'remote-claude-mobile',
        scopes: 'openid profile email offline_access',
      },
      devices: {
        approvalStepUpWindowMs: 300_000,
        inactiveAfterMs: 30 * 24 * 60 * 60 * 1_000,
        inactiveRevokeAfterMs: null,
      },
      diagnostics: {
        operators: [],
        bufferBytes: 32 * 1024 * 1024,
        follow: { maxPerConnection: 2, max: 8 },
        levelElevatedWarnMinutes: 60,
      },
      terminal: {
        stepUpWindowMs: 300_000,
        limits: { maxPerUser: 5, maxConcurrent: 20 },
        scrollbackLines: 1_000,
        idleTtlMs: 1_800_000,
        detachGraceMs: 60_000,
      },
    });
  });

  it.each([
    'NODE_ENV',
    'LOG_LEVEL',
    'RC_BACKEND_PORT',
    'RC_WEB_PORT',
    'DATABASE_URL',
    'OIDC_ISSUER',
    'OIDC_ADDITIONAL_ISSUERS',
    'OIDC_AUDIENCE',
    'OIDC_CLIENT_ID_WEB',
    'OIDC_CLIENT_ID_MOBILE',
    'OIDC_SCOPES',
    'RC_WORKSPACE_ALLOWLIST_FILE',
    'RC_PID_FILE',
    'RC_TERMINAL_STEP_UP_WINDOW_MS',
    'RC_TERMINAL_MAX_PER_USER',
    'RC_TERMINAL_MAX_CONCURRENT',
    'RC_TERMINAL_SCROLLBACK_LINES',
    'RC_TERMINAL_IDLE_TTL_MS',
    'RC_TERMINAL_DETACH_GRACE_MS',
    'RC_SESSION_MAX_CONCURRENT',
    'RC_SESSION_MIN_CONCURRENT',
    'RC_SESSION_MEMORY_FRACTION',
    'RC_SESSION_MEMORY_MB',
    'RC_SESSION_IDLE_TTL_MS',
    'RC_WS_MAX_FRAMES_PER_SECOND',
    'RC_WS_MAX_FRAME_BYTES',
    'RC_WS_MAX_ATTACHED_SESSIONS',
    'RC_SESSION_MAX_TURNS',
    'RC_SESSION_MAX_BUDGET_USD',
    'RC_SESSION_AUTO_COMPACT_ENABLED',
    'RC_SESSION_AUTO_COMPACT_WINDOW',
    'RC_SESSION_DEFAULT_PERMISSION_MODE',
    'RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS',
    'RC_PERMISSION_RULE_MAX_LIFETIME_MS',
    'RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS',
    'RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS',
    'RC_PERMISSION_RULE_RESTORE_WINDOW_MS',
    'RC_CHECKPOINT_DIR',
    'RC_CHECKPOINT_MAX_FILE_BYTES',
    'RC_CHECKPOINT_MAX_STORE_BYTES',
    'RC_AUDIT_RETENTION_DAYS',
    'RC_AUDIT_PURGE_INTERVAL_MS',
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
    'RC_FILES_DOWNLOAD_MAX_BYTES',
    'RC_FILES_ARCHIVE_MAX_ENTRIES',
    'RC_FILES_UPLOAD_MAX_BYTES',
    'RC_FILES_UPLOAD_MAX_ENTRIES',
    'RC_FILES_UPLOAD_MAX_TOTAL_BYTES',
    'RC_FILES_HISTORY_DIR',
    'RC_FILES_HISTORY_MAX_FILE_BYTES',
    'RC_FILES_HISTORY_MAX_PER_FILE',
    'RC_FILES_HISTORY_MAX_STORE_BYTES',
    'RC_FILES_HISTORY_RETENTION_DAYS',
    'RC_FILES_HISTORY_MAX_BATCH_ENTRIES',
    'RC_SEARCH_MAX_MATCHES',
    'RC_SEARCH_LOCATE_MAX_FILES',
    'RC_SEARCH_LOCATE_DEFAULT_RESULTS',
    'RC_SEARCH_LOCATE_MAX_RESULTS',
    'RC_SEARCH_PREVIEW_CONTEXT_CHARS',
    'RC_SEARCH_MAX_FILE_BYTES',
    'RC_SEARCH_MULTILINE_MAX_FILE_BYTES',
    'RC_SEARCH_MAX_CONCURRENT_PER_USER',
    'RC_SEARCH_TIMEOUT_MS',
    'RC_SEARCH_REPLACE_MAX_FILES',
    'RC_SEARCH_PROCESS_MAX_BYTES',
    'RC_SEARCH_LOCATE_CACHE_TTL_MS',
    'RC_TRANSCRIPT_ACTIVE_WINDOW_SECONDS',
    'RC_ATTACHMENT_MAX_BYTES',
    'RC_ATTACHMENT_TTL_SECONDS',
    'RC_ATTACHMENT_MEMORY_BYTES',
    'RC_CONTEXT_WARN_PERCENT',
    'RC_CONTEXT_DRAFT_WINDOW_TOKENS',
    'RC_CONTEXT_MAX_BYTES',
    'RC_TRANSCRIPT_TOOL_RESULT_MAX_BYTES',
    'RC_TRANSCRIPT_IMAGE_MAX_BYTES',
    'RC_TRANSCRIPT_FOLLOW_ACTIVE_MS',
    'RC_TRANSCRIPT_FOLLOW_IDLE_MS',
    'RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION',
    'RC_TRANSCRIPT_FOLLOW_MAX',
  ] as const)('refuses to produce a configuration when %s is missing', (variable) => {
    expect(() => loadConfig(withChange({ [variable]: undefined }))).toThrow(ConfigurationError);
  });

  describe('the variables of an engine, validated with the core (plan 28, B-37)', () => {
    it('reads no model for an engine nobody asked for', () => {
      expect(loadConfig(complete).session.defaults.models).toEqual({});
    });

    it("collects the engine's default model under its own name", () => {
      expect(loadConfig(complete, [claudeEnvironment]).session.defaults.models).toEqual({
        claude: 'claude-sonnet-5',
      });
    });

    it.each(['RC_SESSION_DEFAULT_MODEL', 'RC_MODEL_CHECK_MAX_BUDGET_USD'] as const)(
      'refuses to produce a configuration when %s is missing and the engine is asked',
      (variable) => {
        expect(() =>
          loadConfig(withChange({ [variable]: undefined }), [claudeEnvironment]),
        ).toThrow(ConfigurationError);
      },
    );

    it("does not refuse the core for an engine's own problem — its variable is its own to answer for", () => {
      // Missing only from the engine's point of view: the core never named it, so asking with no
      // engine at all still produces a configuration.
      expect(() => loadConfig(withChange({ RC_SESSION_DEFAULT_MODEL: undefined }))).not.toThrow();
    });
  });

  it.each([
    ['ask', 'ask'],
    ['acceptEdits', 'acceptEdits'],
    ['readOnly', 'readOnly'],
    ['allowAll', 'allowAll'],
    // The names before the canonical modes, still in an older `.env` (plan 28, B-26).
    ['default', 'ask'],
    ['plan', 'readOnly'],
  ])('reads the default mode %s as %s', (raw, mode) => {
    const config = loadConfig(withChange({ RC_SESSION_DEFAULT_PERMISSION_MODE: raw }));

    expect(config.session.defaults.permissionMode).toBe(mode);
  });

  it('names the canonical modes when it refuses a default mode', () => {
    expect(() =>
      loadConfig(withChange({ RC_SESSION_DEFAULT_PERMISSION_MODE: 'bypassPermissions' })),
    ).toThrow(/must be one of ask, acceptEdits, readOnly, allowAll/i);
  });

  it('reads `0` as the sentinel for no ceiling, on turns and on budget alike', () => {
    const config = loadConfig(
      withChange({ RC_SESSION_MAX_TURNS: '0', RC_SESSION_MAX_BUDGET_USD: '0' }),
    );

    expect(config.session.limits.maxTurns).toBe(0);
    expect(config.session.limits.maxBudgetUsd).toBe(0);
  });

  it.each([
    ['true', true],
    ['false', false],
  ])('reads auto-compact as %s', (raw, expected) => {
    expect(
      loadConfig(withChange({ RC_SESSION_AUTO_COMPACT_ENABLED: raw })).session.limits
        .autoCompactEnabled,
    ).toBe(expected);
  });

  it.each([
    ['NODE_ENV', 'staging'],
    ['LOG_LEVEL', 'verbose'],
    ['RC_BACKEND_PORT', 'nope'],
    ['RC_BACKEND_PORT', '0'],
    ['RC_BACKEND_PORT', '65536'],
    ['DATABASE_URL', 'mysql://localhost/db'],
    ['OIDC_ISSUER', 'not-a-url'],
    // Numbers that carry a security decision refuse their own nonsense rather than clamping it:
    // a zero limit is a backend that opens no session, and a negative one is a bug wearing a
    // configuration's clothes.
    ['RC_SESSION_MAX_CONCURRENT', '0'],
    ['RC_SESSION_MAX_CONCURRENT', 'many'],
    ['RC_SESSION_MIN_CONCURRENT', '0'],
    ['RC_SESSION_MEMORY_FRACTION', '0'],
    ['RC_SESSION_MEMORY_FRACTION', '1.5'],
    ['RC_SESSION_MEMORY_MB', '63'],
    ['RC_SESSION_IDLE_TTL_MS', '999'],
    ['RC_WS_MAX_FRAMES_PER_SECOND', '0'],
    ['RC_WS_MAX_FRAME_BYTES', '1023'],
    ['RC_WS_MAX_ATTACHED_SESSIONS', '0'],
    // `0` is the deliberate sentinel for "no ceiling" here — only a negative number is nonsense.
    ['RC_SESSION_MAX_TURNS', '-1'],
    ['RC_SESSION_MAX_BUDGET_USD', '-1'],
    ['RC_SESSION_AUTO_COMPACT_ENABLED', 'yes'],
    ['RC_SESSION_AUTO_COMPACT_WINDOW', '-1'],
    ['RC_SESSION_DEFAULT_PERMISSION_MODE', 'yolo'],
    // Never honoured, so not carried over as anything else (plan 28, B-26).
    ['RC_SESSION_DEFAULT_PERMISSION_MODE', 'bypassPermissions'],
    ['RC_SESSION_DEFAULT_PERMISSION_MODE', ''],
    ['RC_SESSION_DEFAULT_PERMISSION_MODE', 'Ask'],
    ['RC_SESSION_DEFAULT_PERMISSION_MODE', 'constructor'],
    ['RC_CHECKPOINT_MAX_FILE_BYTES', '0'],
    ['RC_CHECKPOINT_MAX_STORE_BYTES', '-1'],
    ['RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS', '0'],
    ['RC_PERMISSION_RULE_MAX_LIFETIME_MS', '0'],
    ['RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS', '0'],
    ['RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS', '0'],
    ['RC_PERMISSION_RULE_RESTORE_WINDOW_MS', '0'],
    ['RC_FILES_TREE_MAX_ENTRIES', '0'],
    ['RC_FILES_LARGE_FILE_BYTES', '0'],
    ['RC_FILES_MAX_EDIT_BYTES', '0'],
    ['RC_FILES_COPY_MAX_ENTRIES', '0'],
    ['RC_FILES_COPY_MAX_BYTES', '0'],
    ['RC_FILES_DELETE_COUNT_CAP', '0'],
    ['RC_FILES_WATCH_WINDOW_MS', '0'],
    ['RC_FILES_WATCH_WINDOW_MS', '10001'],
    ['RC_FILES_WATCH_MAX_CHANGES', '0'],
    ['RC_FILES_WATCH_MAX_PER_CONNECTION', '0'],
    ['RC_FILES_WATCH_MAX_BUFFERED_BYTES', '0'],
    ['RC_FILES_DOWNLOAD_MAX_BYTES', '0'],
    ['RC_FILES_ARCHIVE_MAX_ENTRIES', '0'],
    ['RC_FILES_UPLOAD_MAX_BYTES', '0'],
    ['RC_FILES_UPLOAD_MAX_ENTRIES', '0'],
    ['RC_FILES_UPLOAD_MAX_TOTAL_BYTES', '0'],
    ['RC_FILES_HISTORY_MAX_FILE_BYTES', '0'],
    ['RC_FILES_HISTORY_MAX_PER_FILE', '0'],
    ['RC_FILES_HISTORY_MAX_STORE_BYTES', '0'],
    ['RC_FILES_HISTORY_RETENTION_DAYS', '0'],
    ['RC_FILES_HISTORY_MAX_BATCH_ENTRIES', '0'],
    ['RC_FILES_HISTORY_DIR', ''],
    ['RC_FILES_HISTORY_RETENTION_DAYS', '36501'],
    ['RC_TRANSCRIPT_ACTIVE_WINDOW_SECONDS', '0'],
    ['RC_TRANSCRIPT_ACTIVE_WINDOW_SECONDS', '86401'],
    ['RC_ATTACHMENT_MAX_BYTES', '1023'],
    ['RC_ATTACHMENT_MAX_BYTES', '5242881'],
    ['RC_ATTACHMENT_TTL_SECONDS', '0'],
    ['RC_ATTACHMENT_MEMORY_BYTES', '1023'],
    ['RC_CONTEXT_WARN_PERCENT', '0'],
    ['RC_CONTEXT_WARN_PERCENT', '101'],
    ['RC_CONTEXT_DRAFT_WINDOW_TOKENS', '999'],
    ['RC_CONTEXT_MAX_BYTES', '1023'],
    // Plan 22, S-71.
    ['RC_TRANSCRIPT_TOOL_RESULT_MAX_BYTES', '1023'],
    ['RC_TRANSCRIPT_IMAGE_MAX_BYTES', '67108865'],
    ['RC_TRANSCRIPT_FOLLOW_ACTIVE_MS', '99'],
    ['RC_TRANSCRIPT_FOLLOW_IDLE_MS', 'often'],
    ['RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION', '0'],
    ['RC_TRANSCRIPT_FOLLOW_MAX', '257'],
    ['RC_TRANSCRIPT_FOLLOW_ACTIVE_MS', '20000'],
    ['RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION', '17'],
  ] as const)('refuses %s set to %s', (variable, value) => {
    expect(() => loadConfig(withChange({ [variable]: value }))).toThrow(ConfigurationError);
  });

  // ADR-021 · plan 10, S-88
  describe('the accepted issuers', () => {
    const KEYCLOAK = 'http://localhost:8180/realms/remote-claude';
    const THROUGH_WEB = 'http://localhost:5173/realms/remote-claude';
    const PUBLIC = 'https://name.example.dev/realms/remote-claude';

    it('is OIDC_ISSUER alone when no other is listed, exactly the single issuer of before', () => {
      for (const none of ['', '   ']) {
        expect(loadConfig(withChange({ OIDC_ADDITIONAL_ISSUERS: none })).oidc.issuers).toEqual([
          KEYCLOAK,
        ]);
      }
    });

    it('accepts the others after OIDC_ISSUER, in order and trimmed, the primary first', () => {
      const { issuers } = loadConfig(
        withChange({ OIDC_ADDITIONAL_ISSUERS: ` ${THROUGH_WEB} ,${PUBLIC}` }),
      ).oidc;

      expect(issuers).toEqual([KEYCLOAK, THROUGH_WEB, PUBLIC]);
    });

    it.each([
      ['an entry that is not a URL', 'keycloak'],
      ['an empty entry between two', `${THROUGH_WEB},,${PUBLIC}`],
      ['a trailing comma', `${THROUGH_WEB},`],
      ['a scheme that is not http(s)', 'ftp://localhost/realms/remote-claude'],
      ['OIDC_ISSUER again', KEYCLOAK],
      ['OIDC_ISSUER again, with a trailing slash', `${KEYCLOAK}/`],
      ['the same issuer twice', `${THROUGH_WEB},${THROUGH_WEB}/`],
    ])('refuses to boot with %s, and names the variable', (_what, value) => {
      expect.assertions(2);

      try {
        loadConfig(withChange({ OIDC_ADDITIONAL_ISSUERS: value }));
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigurationError);
        expect(String((error as ConfigurationError).problems)).toContain('OIDC_ADDITIONAL_ISSUERS');
      }
    });

    it('refuses to boot with no issuer at all', () => {
      expect(() =>
        loadConfig(withChange({ OIDC_ISSUER: '', OIDC_ADDITIONAL_ISSUERS: THROUGH_WEB })),
      ).toThrow(ConfigurationError);
    });
  });

  describe('the capacity of the machine — D-01', () => {
    it('refuses a light mode of the editor no file can reach, and names it — plan 07, D-04', () => {
      expect.assertions(2);

      try {
        loadConfig(withChange({ RC_FILES_LARGE_FILE_BYTES: '20', RC_FILES_MAX_EDIT_BYTES: '10' }));
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigurationError);
        expect(String(error)).toContain('RC_FILES_LARGE_FILE_BYTES');
      }
    });

    it('refuses an upload ceiling per file above the whole upload, and names it — plan 07, D-16', () => {
      expect.assertions(2);

      try {
        loadConfig(
          withChange({ RC_FILES_UPLOAD_MAX_BYTES: '20', RC_FILES_UPLOAD_MAX_TOTAL_BYTES: '10' }),
        );
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigurationError);
        expect(String(error)).toContain('RC_FILES_UPLOAD_MAX_BYTES');
      }
    });

    it('refuses an attachment ceiling above the memory all of them may hold, and names it — plan 08, D-02', () => {
      expect.assertions(2);

      try {
        loadConfig(
          withChange({ RC_ATTACHMENT_MAX_BYTES: '4096', RC_ATTACHMENT_MEMORY_BYTES: '2048' }),
        );
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigurationError);
        expect(String(error)).toContain('RC_ATTACHMENT_MAX_BYTES');
      }
    });

    it('refuses a floor above the ceiling, and names the floor', () => {
      expect.assertions(2);

      try {
        loadConfig(
          withChange({ RC_SESSION_MIN_CONCURRENT: '11', RC_SESSION_MAX_CONCURRENT: '10' }),
        );
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigurationError);
        expect((error as ConfigurationError).problems[0]).toContain('RC_SESSION_MIN_CONCURRENT');
      }
    });

    it('accepts a floor equal to the ceiling — a fixed number, on purpose', () => {
      const { capacity } = loadConfig(
        withChange({ RC_SESSION_MIN_CONCURRENT: '4', RC_SESSION_MAX_CONCURRENT: '4' }),
      ).session;

      expect(capacity).toMatchObject({ floor: 4, ceiling: 4 });
    });

    it('accepts the whole of the RAM, and the shortest idle TTL there is', () => {
      const { session } = loadConfig(
        withChange({ RC_SESSION_MEMORY_FRACTION: '1', RC_SESSION_IDLE_TTL_MS: '1000' }),
      );

      expect(session.capacity.memoryFraction).toBe(1);
      expect(session.idleTtlMs).toBe(1_000);
    });
  });

  describe('the terminal step-up window — plan 12, D-02', () => {
    it('refuses a window below the floor — S-22', () => {
      const underFloor = String(TERMINAL_STEP_UP_WINDOW_FLOOR_MS - 1);

      expect(() => loadConfig(withChange({ RC_TERMINAL_STEP_UP_WINDOW_MS: underFloor }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts a window exactly at the floor', () => {
      const atFloor = String(TERMINAL_STEP_UP_WINDOW_FLOOR_MS);

      expect(
        loadConfig(withChange({ RC_TERMINAL_STEP_UP_WINDOW_MS: atFloor })).terminal.stepUpWindowMs,
      ).toBe(TERMINAL_STEP_UP_WINDOW_FLOOR_MS);
    });

    it('refuses a window above the ceiling — S-22', () => {
      const overCeiling = String(TERMINAL_STEP_UP_WINDOW_CEILING_MS + 1);

      expect(() => loadConfig(withChange({ RC_TERMINAL_STEP_UP_WINDOW_MS: overCeiling }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts a window exactly at the ceiling', () => {
      const atCeiling = String(TERMINAL_STEP_UP_WINDOW_CEILING_MS);

      expect(
        loadConfig(withChange({ RC_TERMINAL_STEP_UP_WINDOW_MS: atCeiling })).terminal
          .stepUpWindowMs,
      ).toBe(TERMINAL_STEP_UP_WINDOW_CEILING_MS);
    });
  });

  // Plan 17, S-137: the approval of a device has its own window, the terminal's bounds.
  describe('the device approval step-up window — plan 17, D-12', () => {
    it.each([
      ['below the floor', DEVICE_APPROVAL_STEP_UP_WINDOW_FLOOR_MS - 1],
      ['above the ceiling', DEVICE_APPROVAL_STEP_UP_WINDOW_CEILING_MS + 1],
    ])('refuses a window %s — S-137', (_label, windowMs) => {
      expect(() =>
        loadConfig(withChange({ RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS: String(windowMs) })),
      ).toThrow(ConfigurationError);
    });

    it.each([DEVICE_APPROVAL_STEP_UP_WINDOW_FLOOR_MS, DEVICE_APPROVAL_STEP_UP_WINDOW_CEILING_MS])(
      'accepts %i, at a bound — S-137',
      (windowMs) => {
        expect(
          loadConfig(withChange({ RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS: String(windowMs) })).devices
            .approvalStepUpWindowMs,
        ).toBe(windowMs);
      },
    );

    it.each([
      ['absent', undefined],
      ['empty', ''],
    ])('is five minutes when %s — S-137', (_label, value) => {
      expect(
        loadConfig(withChange({ RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS: value })).devices
          .approvalStepUpWindowMs,
      ).toBe(DEVICE_APPROVAL_STEP_UP_WINDOW_DEFAULT_MS);
      expect(DEVICE_APPROVAL_STEP_UP_WINDOW_DEFAULT_MS).toBe(300_000);
    });

    // S-139: the two windows are two variables, and moving one leaves the other where it was.
    it("changing it leaves the terminal's window alone — S-139", () => {
      const config = loadConfig(
        withChange({
          RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS: String(DEVICE_APPROVAL_STEP_UP_WINDOW_CEILING_MS),
        }),
      );

      expect(config.devices.approvalStepUpWindowMs).toBe(DEVICE_APPROVAL_STEP_UP_WINDOW_CEILING_MS);
      expect(config.terminal.stepUpWindowMs).toBe(300_000);
    });
  });

  // Plan 18: the operators, the buffer of the log and the ceilings of the live follow.
  describe('the logs and diagnostics — plan 18, B-09, B-12, B-36', () => {
    it('reads the operators by `sub`, comma-separated', () => {
      expect(
        loadConfig(withChange({ RC_OPERATOR_SUBS: 'auth|42,00000000-0000-4000-8000-000000000001' }))
          .diagnostics.operators,
      ).toEqual(['auth|42', '00000000-0000-4000-8000-000000000001']);
    });

    it.each([
      ['absent', undefined],
      ['empty', ''],
    ])('declares nobody an operator when the list is %s — S-07', (_label, value) => {
      expect(loadConfig(withChange({ RC_OPERATOR_SUBS: value })).diagnostics.operators).toEqual([]);
    });

    it.each(['auth|42,', ',auth|42', 'auth|42,,auth|7', 'auth|42, auth|7', 'auth 42', ' '])(
      'stops the boot on a malformed list %j — never "everybody" — S-10',
      (value) => {
        expect(() => loadConfig(withChange({ RC_OPERATOR_SUBS: value }))).toThrow(
          /RC_OPERATOR_SUBS/,
        );
      },
    );

    it.each([
      ['0', 0],
      ['1048576', 1_048_576],
      ['', 32 * 1024 * 1024],
      [undefined, 32 * 1024 * 1024],
    ])('reads the buffer of the log %j as %i bytes — 0 switches it off', (value, bytes) => {
      expect(loadConfig(withChange({ RC_LOG_BUFFER_BYTES: value })).diagnostics.bufferBytes).toBe(
        bytes,
      );
    });

    it.each(['-1', '1.5', 'big', String(1024 ** 3 + 1)])(
      'refuses %s as the buffer of the log',
      (value) => {
        expect(() => loadConfig(withChange({ RC_LOG_BUFFER_BYTES: value }))).toThrow(
          ConfigurationError,
        );
      },
    );

    it('reads the ceilings of the live follow', () => {
      expect(
        loadConfig(withChange({ RC_LOG_FOLLOW_MAX_PER_CONNECTION: '4', RC_LOG_FOLLOW_MAX: '32' }))
          .diagnostics.follow,
      ).toEqual({ maxPerConnection: 4, max: 32 });
    });

    it.each([
      [{ RC_LOG_FOLLOW_MAX_PER_CONNECTION: '0' }],
      [{ RC_LOG_FOLLOW_MAX_PER_CONNECTION: '17' }],
      [{ RC_LOG_FOLLOW_MAX: '65' }],
      [{ RC_LOG_FOLLOW_MAX_PER_CONNECTION: '9' }],
      [{ RC_LOG_FOLLOW_MAX_PER_CONNECTION: '5', RC_LOG_FOLLOW_MAX: '4' }],
    ])('refuses %j — one connection never above the server', (change) => {
      expect(() => loadConfig(withChange(change))).toThrow(ConfigurationError);
    });

    it.each([
      ['15', 15],
      ['', 60],
      [undefined, 60],
    ])('reads the warning of a raised level %j as %i minutes — S-133', (value, minutes) => {
      expect(
        loadConfig(withChange({ RC_LOG_LEVEL_ELEVATED_WARN_MINUTES: value })).diagnostics
          .levelElevatedWarnMinutes,
      ).toBe(minutes);
    });

    it.each(['0', '10081', '1.5'])('refuses %s minutes before a raised level warns', (value) => {
      expect(() => loadConfig(withChange({ RC_LOG_LEVEL_ELEVATED_WARN_MINUTES: value }))).toThrow(
        ConfigurationError,
      );
    });
  });

  // Plan 17, D-09: an inactive device is flagged after a threshold, and revoked only when configured.
  describe('the inactive device — plan 17, D-09', () => {
    const DAY_MS = 24 * 60 * 60 * 1_000;

    it.each([
      ['absent', undefined],
      ['empty', ''],
    ])('flags after thirty days when the threshold is %s', (_label, value) => {
      expect(
        loadConfig(withChange({ RC_DEVICE_INACTIVE_AFTER_DAYS: value })).devices.inactiveAfterMs,
      ).toBe(30 * DAY_MS);
    });

    it('flags after the days configured', () => {
      expect(
        loadConfig(withChange({ RC_DEVICE_INACTIVE_AFTER_DAYS: '45' })).devices.inactiveAfterMs,
      ).toBe(45 * DAY_MS);
    });

    it.each(['0', '366', 'soon'])('refuses %s as the flag threshold', (value) => {
      expect(() => loadConfig(withChange({ RC_DEVICE_INACTIVE_AFTER_DAYS: value }))).toThrow(
        ConfigurationError,
      );
    });

    // S-69: absent is never.
    it.each([
      ['absent', undefined],
      ['empty', ''],
    ])('never revokes on its own when the revocation is %s — S-69', (_label, value) => {
      expect(
        loadConfig(withChange({ RC_DEVICE_INACTIVE_REVOKE_DAYS: value })).devices
          .inactiveRevokeAfterMs,
      ).toBeNull();
    });

    // S-71: below a week stops the boot; a week passes.
    it('refuses a revocation below seven days — S-71', () => {
      expect(() =>
        loadConfig(
          withChange({
            RC_DEVICE_INACTIVE_REVOKE_DAYS: String(DEVICE_INACTIVE_REVOKE_FLOOR_DAYS - 1),
          }),
        ),
      ).toThrow(ConfigurationError);
      expect(DEVICE_INACTIVE_REVOKE_FLOOR_DAYS).toBe(7);
    });

    it('revokes after the days configured, from seven up — S-71', () => {
      expect(
        loadConfig(withChange({ RC_DEVICE_INACTIVE_REVOKE_DAYS: '7' })).devices
          .inactiveRevokeAfterMs,
      ).toBe(7 * DAY_MS);
    });
  });

  describe('the terminal limits — plan 12, D-06', () => {
    it.each(['RC_TERMINAL_MAX_PER_USER', 'RC_TERMINAL_MAX_CONCURRENT'] as const)(
      'refuses %s below the floor of 1',
      (variable) => {
        expect(() => loadConfig(withChange({ [variable]: '0' }))).toThrow(ConfigurationError);
      },
    );

    it('refuses a per-user limit above its ceiling', () => {
      expect(() => loadConfig(withChange({ RC_TERMINAL_MAX_PER_USER: '21' }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts a per-user limit exactly at its ceiling', () => {
      expect(
        loadConfig(withChange({ RC_TERMINAL_MAX_PER_USER: '20' })).terminal.limits.maxPerUser,
      ).toBe(20);
    });

    it('refuses an installation-wide limit above its ceiling', () => {
      expect(() => loadConfig(withChange({ RC_TERMINAL_MAX_CONCURRENT: '201' }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts an installation-wide limit exactly at its ceiling', () => {
      expect(
        loadConfig(withChange({ RC_TERMINAL_MAX_CONCURRENT: '200' })).terminal.limits.maxConcurrent,
      ).toBe(200);
    });
  });

  describe('the scrollback of the headless mirror — plan 12, D-07', () => {
    it('refuses a value below the floor', () => {
      const underFloor = String(TERMINAL_SCROLLBACK_LINES_FLOOR - 1);

      expect(() => loadConfig(withChange({ RC_TERMINAL_SCROLLBACK_LINES: underFloor }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts a value exactly at the floor', () => {
      const atFloor = String(TERMINAL_SCROLLBACK_LINES_FLOOR);

      expect(
        loadConfig(withChange({ RC_TERMINAL_SCROLLBACK_LINES: atFloor })).terminal.scrollbackLines,
      ).toBe(TERMINAL_SCROLLBACK_LINES_FLOOR);
    });

    it('refuses a value above the ceiling', () => {
      const overCeiling = String(TERMINAL_SCROLLBACK_LINES_CEILING + 1);

      expect(() => loadConfig(withChange({ RC_TERMINAL_SCROLLBACK_LINES: overCeiling }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts a value exactly at the ceiling', () => {
      const atCeiling = String(TERMINAL_SCROLLBACK_LINES_CEILING);

      expect(
        loadConfig(withChange({ RC_TERMINAL_SCROLLBACK_LINES: atCeiling })).terminal
          .scrollbackLines,
      ).toBe(TERMINAL_SCROLLBACK_LINES_CEILING);
    });
  });

  describe('the terminal idle TTL — plan 12, D-06, S-93', () => {
    it('refuses a value below the floor', () => {
      const underFloor = String(TERMINAL_IDLE_TTL_FLOOR_MS - 1);

      expect(() => loadConfig(withChange({ RC_TERMINAL_IDLE_TTL_MS: underFloor }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts a value exactly at the floor', () => {
      const atFloor = String(TERMINAL_IDLE_TTL_FLOOR_MS);

      expect(loadConfig(withChange({ RC_TERMINAL_IDLE_TTL_MS: atFloor })).terminal.idleTtlMs).toBe(
        TERMINAL_IDLE_TTL_FLOOR_MS,
      );
    });

    it('refuses a value above the ceiling', () => {
      const overCeiling = String(TERMINAL_IDLE_TTL_CEILING_MS + 1);

      expect(() => loadConfig(withChange({ RC_TERMINAL_IDLE_TTL_MS: overCeiling }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts a value exactly at the ceiling', () => {
      const atCeiling = String(TERMINAL_IDLE_TTL_CEILING_MS);

      expect(
        loadConfig(withChange({ RC_TERMINAL_IDLE_TTL_MS: atCeiling })).terminal.idleTtlMs,
      ).toBe(TERMINAL_IDLE_TTL_CEILING_MS);
    });

    it('refuses the empty string — this TTL has no "off" (D-06)', () => {
      expect(() => loadConfig(withChange({ RC_TERMINAL_IDLE_TTL_MS: '' }))).toThrow(
        ConfigurationError,
      );
    });
  });

  describe('the terminal detach grace — plan 12, D-06, S-93', () => {
    it('refuses a value below the floor', () => {
      const underFloor = String(TERMINAL_DETACH_GRACE_FLOOR_MS - 1);

      expect(() => loadConfig(withChange({ RC_TERMINAL_DETACH_GRACE_MS: underFloor }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts a value exactly at the floor', () => {
      const atFloor = String(TERMINAL_DETACH_GRACE_FLOOR_MS);

      expect(
        loadConfig(withChange({ RC_TERMINAL_DETACH_GRACE_MS: atFloor })).terminal.detachGraceMs,
      ).toBe(TERMINAL_DETACH_GRACE_FLOOR_MS);
    });

    it('refuses a value above the ceiling', () => {
      const overCeiling = String(TERMINAL_DETACH_GRACE_CEILING_MS + 1);

      expect(() => loadConfig(withChange({ RC_TERMINAL_DETACH_GRACE_MS: overCeiling }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts a value exactly at the ceiling', () => {
      const atCeiling = String(TERMINAL_DETACH_GRACE_CEILING_MS);

      expect(
        loadConfig(withChange({ RC_TERMINAL_DETACH_GRACE_MS: atCeiling })).terminal.detachGraceMs,
      ).toBe(TERMINAL_DETACH_GRACE_CEILING_MS);
    });
  });

  describe('the lifetime of a persisted rule — S-60', () => {
    it('refuses a ceiling past what the code allows, so no variable makes a rule permanent', () => {
      const overCeiling = String(RULE_LIFETIME_CEILING_MS + 1);

      expect(() =>
        loadConfig(
          withChange({
            RC_PERMISSION_RULE_MAX_LIFETIME_MS: overCeiling,
            RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS: '1000',
          }),
        ),
      ).toThrow(ConfigurationError);
    });

    it('accepts a ceiling exactly at what the code allows', () => {
      const atCeiling = String(RULE_LIFETIME_CEILING_MS);

      expect(
        loadConfig(withChange({ RC_PERMISSION_RULE_MAX_LIFETIME_MS: atCeiling })).permission
          .ruleMaxLifetimeMs,
      ).toBe(RULE_LIFETIME_CEILING_MS);
    });

    it('refuses a default above the ceiling, and names the variable', () => {
      // Every rule granted from an approval card would then be refused by the installation's own
      // ceiling: the product configured to reject its own default.
      expect.assertions(2);

      try {
        loadConfig(
          withChange({
            RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS: '7776000001',
            RC_PERMISSION_RULE_MAX_LIFETIME_MS: '7776000000',
          }),
        );
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigurationError);
        expect((error as ConfigurationError).problems[0]).toContain(
          'RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS',
        );
      }
    });

    it('accepts a default equal to the ceiling', () => {
      expect(loadConfig(complete).permission.ruleDefaultLifetimeMs).toBe(7_776_000_000);
    });
  });

  describe('the lifetime of a persisted deny rule — plan 15, D-04, S-37, S-38', () => {
    it('reads its own default and ceiling, apart from allow', () => {
      expect(loadConfig(complete).permission).toMatchObject({
        ruleDenyDefaultLifetimeMs: 31_536_000_000,
        ruleDenyMaxLifetimeMs: 157_680_000_000,
      });
    });

    it('accepts a ceiling exactly at what the code allows — five years', () => {
      const atCeiling = String(RULE_DENY_LIFETIME_CEILING_MS);

      expect(
        loadConfig(withChange({ RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS: atCeiling })).permission
          .ruleDenyMaxLifetimeMs,
      ).toBe(RULE_DENY_LIFETIME_CEILING_MS);
    });

    it('refuses a ceiling one millisecond past what the code allows — the boot goes down', () => {
      const overCeiling = String(RULE_DENY_LIFETIME_CEILING_MS + 1);

      expect(() =>
        loadConfig(
          withChange({
            RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS: overCeiling,
            RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS: '1000',
          }),
        ),
      ).toThrow(ConfigurationError);
    });

    it('refuses a default above its own ceiling, and names the variable', () => {
      expect.assertions(2);

      try {
        loadConfig(
          withChange({
            RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS: '157680000001',
            RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS: '157680000000',
          }),
        );
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigurationError);
        expect((error as ConfigurationError).problems[0]).toContain(
          'RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS',
        );
      }
    });
  });

  describe('the undo window of a revocation — plan 15, D-11', () => {
    it('reads it', () => {
      expect(loadConfig(complete).permission.ruleRestoreWindowMs).toBe(600_000);
    });

    it('accepts a window exactly at what the code allows — one hour', () => {
      const atCeiling = String(RULE_RESTORE_WINDOW_CEILING_MS);

      expect(
        loadConfig(withChange({ RC_PERMISSION_RULE_RESTORE_WINDOW_MS: atCeiling })).permission
          .ruleRestoreWindowMs,
      ).toBe(RULE_RESTORE_WINDOW_CEILING_MS);
    });

    it('refuses a window one millisecond past what the code allows — the boot goes down', () => {
      const overCeiling = String(RULE_RESTORE_WINDOW_CEILING_MS + 1);

      expect(() =>
        loadConfig(withChange({ RC_PERMISSION_RULE_RESTORE_WINDOW_MS: overCeiling })),
      ).toThrow(ConfigurationError);
    });
  });

  describe('the deadline of a question — plan 24, S-26', () => {
    it('is its own, beside the deadline of a permission', () => {
      const { permission } = loadConfig(withChange({ RC_QUESTION_TIMEOUT_MS: '300000' }));

      expect(permission).toMatchObject({ timeoutMs: 120_000, questionTimeoutMs: 300_000 });
    });

    it.each([undefined, '0', '-1', 'ten minutes', '1.5'])(
      'refuses to boot with a deadline of %s',
      (value) => {
        expect(() => loadConfig(withChange({ RC_QUESTION_TIMEOUT_MS: value }))).toThrow(
          ConfigurationError,
        );
      },
    );
  });

  describe('the retention of the trail — S-33', () => {
    it('refuses a window below the ninety-day floor, rather than raising it in silence', () => {
      expect(() => loadConfig(withChange({ RC_AUDIT_RETENTION_DAYS: '89' }))).toThrow(
        ConfigurationError,
      );
    });

    it('accepts the floor itself, and a longer window', () => {
      expect(loadConfig(withChange({ RC_AUDIT_RETENTION_DAYS: '90' })).audit.retentionDays).toBe(
        90,
      );
      expect(loadConfig(withChange({ RC_AUDIT_RETENTION_DAYS: '365' })).audit.retentionDays).toBe(
        365,
      );
    });

    it.each(['ninety', '90.5', '0', '-90', '36501'])('refuses a window of %s', (value) => {
      expect(() => loadConfig(withChange({ RC_AUDIT_RETENTION_DAYS: value }))).toThrow(
        ConfigurationError,
      );
    });
  });

  describe('the purge job — S-82', () => {
    it('switches the job off only with the literal word', () => {
      expect(
        loadConfig(withChange({ RC_AUDIT_PURGE_INTERVAL_MS: 'off' })).audit.purgeIntervalMs,
      ).toBeNull();
    });

    // Switched off by configuration, never by accident: a zero or an empty value is a mistake,
    // and a mistake stops the boot instead of quietly ending the retention promise.
    it.each(['0', '', 'OFF', 'false', String(AUDIT_PURGE_MIN_INTERVAL_MS - 1), '-1'])(
      'refuses an interval of "%s"',
      (value) => {
        expect(() => loadConfig(withChange({ RC_AUDIT_PURGE_INTERVAL_MS: value }))).toThrow(
          ConfigurationError,
        );
      },
    );

    it('accepts the shortest interval there is', () => {
      expect(
        loadConfig(withChange({ RC_AUDIT_PURGE_INTERVAL_MS: String(AUDIT_PURGE_MIN_INTERVAL_MS) }))
          .audit.purgeIntervalMs,
      ).toBe(60_000);
    });
  });

  describe('the idle-session reaper — D-02', () => {
    it('switches the reaper off only with the literal word', () => {
      expect(
        loadConfig(withChange({ RC_SESSION_IDLE_TTL_MS: 'off' })).session.idleTtlMs,
      ).toBeNull();
    });

    // Switched off by configuration, never by accident: a zero or an empty value is a mistake,
    // and a mistake stops the boot instead of quietly ending every subprocess's reclaim.
    it.each(['0', '', 'OFF', 'false', String(SESSION_IDLE_TTL_FLOOR_MS - 1), '-1'])(
      'refuses a TTL of "%s"',
      (value) => {
        expect(() => loadConfig(withChange({ RC_SESSION_IDLE_TTL_MS: value }))).toThrow(
          ConfigurationError,
        );
      },
    );

    it('accepts the shortest TTL there is', () => {
      expect(
        loadConfig(withChange({ RC_SESSION_IDLE_TTL_MS: String(SESSION_IDLE_TTL_FLOOR_MS) }))
          .session.idleTtlMs,
      ).toBe(1_000);
    });
  });

  describe('what `pnpm db` reads — D-22', () => {
    const database = {
      LOG_LEVEL: 'info',
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      RC_AUDIT_RETENTION_DAYS: '120',
    };

    it('needs the database, the log level and the window, and nothing else', () => {
      expect(loadDatabaseConfig(database)).toEqual({
        logLevel: 'info',
        databaseUrl: 'postgresql://u:p@localhost:5432/db',
        audit: { retentionDays: 120 },
      });
    });

    it('holds the command to the same floor as the boot — S-33', () => {
      expect(() => loadDatabaseConfig({ ...database, RC_AUDIT_RETENTION_DAYS: '89' })).toThrow(
        ConfigurationError,
      );
    });

    it.each(['LOG_LEVEL', 'DATABASE_URL', 'RC_AUDIT_RETENTION_DAYS'] as const)(
      'refuses to run without %s',
      (variable) => {
        expect(() => loadDatabaseConfig({ ...database, [variable]: undefined })).toThrow(
          ConfigurationError,
        );
      },
    );
  });

  it('enables every engine an adapter registers, with no default, when both are empty — plan 28, S-28', () => {
    expect(loadConfig(complete).engines).toEqual({ enabled: [], default: null });
  });

  it('reads the engines enabled, comma-separated and trimmed, and the default', () => {
    expect(
      loadConfig({
        ...complete,
        RC_ENGINES_ENABLED: ' claude , codex ,',
        RC_ENGINE_DEFAULT: ' codex ',
      }).engines,
    ).toEqual({ enabled: ['claude', 'codex'], default: 'codex' });
  });

  it('leaves the engines unset as empty, and the default unset as none', () => {
    const rest = { ...complete, RC_ENGINES_ENABLED: undefined, RC_ENGINE_DEFAULT: undefined };

    expect(loadConfig(rest).engines).toEqual({ enabled: [], default: null });
  });

  it('makes the allowlist path absolute, whatever the working directory turns out to be', () => {
    // The backend is started from different directories by `pnpm dev`, by the e2e script and by a
    // service manager. A relative path that resolved differently in each would be an allowlist
    // that means something different depending on who started the process.
    const config = loadConfig(withChange({ RC_WORKSPACE_ALLOWLIST_FILE: 'infra/allowlist.yaml' }));

    expect(config.workspaceAllowlistFile.startsWith('/')).toBe(true);
    expect(config.workspaceAllowlistFile.endsWith('/infra/allowlist.yaml')).toBe(true);
  });

  it('accepts the boundary ports', () => {
    expect(loadConfig(withChange({ RC_BACKEND_PORT: '1' })).port).toBe(1);
    expect(loadConfig(withChange({ RC_BACKEND_PORT: '65535' })).port).toBe(65_535);
  });

  it('names the variable and what was expected, so the message is actionable', () => {
    expect.assertions(2);

    try {
      loadConfig(withChange({ RC_BACKEND_PORT: 'nope' }));
    } catch (error) {
      expect((error as ConfigurationError).problems[0]).toContain('RC_BACKEND_PORT');
      expect((error as ConfigurationError).message).toContain('invalid environment');
    }
  });

  it('lists every problem at once, instead of one boot attempt per mistake', () => {
    expect.assertions(1);

    try {
      loadConfig(withChange({ NODE_ENV: undefined, LOG_LEVEL: undefined }));
    } catch (error) {
      expect((error as ConfigurationError).problems).toHaveLength(2);
    }
  });
});

describe('the pid file — plan 06, B-11', () => {
  it('writes none when it is off', () => {
    expect(loadConfig(withChange({ RC_PID_FILE: 'off' })).pidFile).toBeNull();
  });

  it('makes the path absolute, whatever the working directory', () => {
    const config = loadConfig(withChange({ RC_PID_FILE: '.run/backend.pid' }));

    expect(config.pidFile?.startsWith('/')).toBe(true);
    expect(config.pidFile?.endsWith('/.run/backend.pid')).toBe(true);
  });

  it('refuses an empty value — off is the word, never a blank', () => {
    expect(() => loadConfig(withChange({ RC_PID_FILE: '' }))).toThrow(ConfigurationError);
  });
});

describe('the folders of claude — plan 13, B-35 and B-47', () => {
  it('makes both absolute, whatever the working directory — a relative one failed every marketplace', () => {
    const settings = loadClaudeSettings(
      withChange({
        RC_PLUGIN_DOWNLOAD_DIR: './.data/claude-plugins',
        RC_SKILLS_PLUGIN_DIR: './.data/claude-skills-plugins',
      }),
    );

    expect(settings.pluginDownloadDir).toBe(path.resolve('.data/claude-plugins'));
    expect(settings.skillsPluginDir).toBe(path.resolve('.data/claude-skills-plugins'));
  });

  it('keeps an absolute one as it is', () => {
    expect(loadClaudeSettings(complete).pluginDownloadDir).toBe(
      '/var/lib/remote-claude/claude-plugins',
    );
  });
});

describe('the schemes of another repository — plan 29, B-05, S-32', () => {
  it('is https alone when the variable is not set', () => {
    expect(
      loadClaudeSettings(withChange({ RC_PLUGIN_SOURCE_SCHEMES: undefined })).pluginSourceSchemes,
    ).toEqual(['https']);
  });

  it('reads a comma list, trimmed and in lower case', () => {
    expect(
      loadClaudeSettings(withChange({ RC_PLUGIN_SOURCE_SCHEMES: 'https, FILE' }))
        .pluginSourceSchemes,
    ).toEqual(['https', 'file']);
  });

  it('collapses a scheme listed twice', () => {
    expect(
      loadClaudeSettings(withChange({ RC_PLUGIN_SOURCE_SCHEMES: 'https,ssh,HTTPS' }))
        .pluginSourceSchemes,
    ).toEqual(['https', 'ssh']);
  });

  it.each(['', 'ftp', 'https,,', 'https,ext'])('refuses %j at boot', (value) => {
    expect(() => loadClaudeSettings(withChange({ RC_PLUGIN_SOURCE_SCHEMES: value }))).toThrow(
      ConfigurationError,
    );
  });
});

describe('the configuration the repository ships — plan 08, B-42', () => {
  /** What `.env.example` sets each name to — the file `pnpm dev` loads into the backend. */
  function shipped(): Record<string, string> {
    const file = fileURLToPath(new URL('../../../../../.env.example', import.meta.url));

    return Object.fromEntries(
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line) => {
          const match = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(\S*)/.exec(line);
          return match === null ? [] : [[match[1], match[2]]];
        }),
    );
  }

  it('attaches every session the installation can run, the tabs not on screen included — S-191', () => {
    // The panel keeps the sessions of every folder tab attached (D-11): a ceiling of attachments
    // below the ceiling of sessions would leave one of them deaf to its own questions.
    const env = shipped();

    expect(Number(env['RC_WS_MAX_ATTACHED_SESSIONS'])).toBeGreaterThanOrEqual(
      Number(env['RC_SESSION_MAX_CONCURRENT']),
    );
  });
});

describe('the proxies whose forwarded header is believed — plan 14, D-06', () => {
  it('reads comma-separated addresses, and none when empty or absent', () => {
    expect(
      loadConfig(withChange({ RC_TRUSTED_PROXIES: ' 10.0.0.1 , ::1' })).websocket.trustedProxies,
    ).toEqual(['10.0.0.1', '::1']);
    expect(loadConfig(withChange({ RC_TRUSTED_PROXIES: '' })).websocket.trustedProxies).toEqual([]);
    expect(
      loadConfig(withChange({ RC_TRUSTED_PROXIES: undefined })).websocket.trustedProxies,
    ).toEqual([]);
  });

  it('refuses what is not an address', () => {
    expect(() => loadConfig(withChange({ RC_TRUSTED_PROXIES: 'proxy.local' }))).toThrow(
      ConfigurationError,
    );
  });
});

describe('the reminders of a decision — plan 31, D-10', () => {
  it('reads the steps in every unit, the default when absent, and none when empty', () => {
    expect(
      loadConfig(withChange({ RC_DECISION_REMINDERS: ' 45s, 30m ,2h,1d' })).decision
        .reminderStepsMs,
    ).toEqual([45_000, 1_800_000, 7_200_000, 86_400_000]);
    expect(
      loadConfig(withChange({ RC_DECISION_REMINDERS: undefined })).decision.reminderStepsMs,
    ).toEqual([1_800_000, 7_200_000, 28_800_000]);
    expect(loadConfig(withChange({ RC_DECISION_REMINDERS: '' })).decision.reminderStepsMs).toEqual(
      [],
    );
  });

  it('accepts a week, and refuses past it, a step out of order, a repeated one and a malformed one', () => {
    expect(
      loadConfig(withChange({ RC_DECISION_REMINDERS: '7d' })).decision.reminderStepsMs,
    ).toEqual([604_800_000]);
    for (const value of ['8d', '2h,30m', '30m,30m', '30', 'soon', '0m']) {
      expect(() => loadConfig(withChange({ RC_DECISION_REMINDERS: value }))).toThrow(
        ConfigurationError,
      );
    }
  });
});

describe('how many responders may be alive at once — plan 35, D-17', () => {
  it('reads it, with 2 when absent, and refuses a value out of its bounds', () => {
    expect(loadConfig(withChange({ RC_WORKFLOW_MAX_RESPONDERS: '5' })).workflow.maxResponders).toBe(
      5,
    );
    expect(
      loadConfig(withChange({ RC_WORKFLOW_MAX_RESPONDERS: undefined })).workflow.maxResponders,
    ).toBe(2);
    expect(() => loadConfig(withChange({ RC_WORKFLOW_MAX_RESPONDERS: '0' }))).toThrow();
  });
});

describe('how long a workflow is waited for to take a question — plan 35, B-05', () => {
  it('reads it, with 2 s when absent, and refuses a value out of its bounds', () => {
    expect(
      loadConfig(withChange({ RC_WORKFLOW_CLAIM_TIMEOUT_MS: '500' })).permission.claimTimeoutMs,
    ).toBe(500);
    expect(
      loadConfig(withChange({ RC_WORKFLOW_CLAIM_TIMEOUT_MS: undefined })).permission.claimTimeoutMs,
    ).toBe(2_000);
    expect(() => loadConfig(withChange({ RC_WORKFLOW_CLAIM_TIMEOUT_MS: '50' }))).toThrow();
    expect(() => loadConfig(withChange({ RC_WORKFLOW_CLAIM_TIMEOUT_MS: '60001' }))).toThrow();
  });
});

describe('the ceilings of the workflows — plan 32, D-22, S-42', () => {
  it('reads every ceiling, and the defaults of §6.9 when absent', () => {
    const absent = withChange({
      RC_WORKFLOW_MAX_DEPTH: undefined,
      RC_WORKFLOW_MAX_RUNS_PER_HOUR: undefined,
      RC_WORKFLOW_MAX_TIMEOUT: undefined,
      RC_WORKFLOW_MAX_COST_USD: undefined,
      RC_WORKFLOW_MAX_SESSIONS: undefined,
      RC_WORKFLOW_MAX_VISITS: undefined,
      RC_WORKFLOW_HOLD_FOR_MS: undefined,
      RC_WORKFLOW_MAX_PARALLEL: undefined,
      RC_WORKFLOW_MAX_WATCHERS: undefined,
      RC_WORKFLOW_HELD_MAX: undefined,
      RC_WORKFLOW_HELD_TTL: undefined,
      RC_WORKFLOW_IMPORT_MAX_FILE_BYTES: undefined,
      RC_WORKFLOW_IMPORT_MAX_ENTRIES: undefined,
      RC_WORKFLOW_IMPORT_MAX_ZIP_BYTES: undefined,
      RC_WORKFLOW_IMPORT_MAX_UNZIPPED_BYTES: undefined,
      RC_WORKFLOW_IMPORT_MAX_ALIASES: undefined,
      RC_WORKFLOW_RUN_EXPORT_MAX_RUNS: undefined,
      RC_WORKFLOW_RUN_EXPORT_MAX_BYTES: undefined,
      RC_WORKFLOW_RUN_IMPORT_MAX_UPLOAD_BYTES: undefined,
      RC_WORKFLOW_RUN_IMPORT_MAX_ENTRY_BYTES: undefined,
      RC_WORKFLOW_RUN_IMPORT_MAX_UNZIPPED_BYTES: undefined,
      RC_WORKFLOW_RUN_IMPORT_MAX_ENTRIES: undefined,
      RC_WORKFLOW_RUN_IMPORT_MAX_RATIO: undefined,
      RC_WORKFLOW_RUN_LOG_MAX_BYTES: undefined,
      RC_WORKFLOW_SCHEDULE_TICK_MS: undefined,
    });

    expect(loadConfig(absent).workflow).toEqual({
      maxResponders: 2,
      ceilings: {
        maxDepth: 5,
        maxRunsPerHour: 60,
        timeoutMs: null,
        maxCostUsd: null,
        maxSessions: 200,
        maxVisits: 10,
        maxParallel: 10,
        maxIterations: 50,
        holdForMs: 600_000,
      },
      maxWatchers: 20,
      held: { max: 20, ttlMs: 24 * 3_600_000 },
      imports: {
        fileBytes: 262_144,
        entries: 100,
        zipBytes: 2_097_152,
        unzippedBytes: 8_388_608,
        aliases: 1_000,
      },
      runExports: { runs: 200, bytes: 536_870_912 },
      runImports: {
        uploadBytes: 67_108_864,
        entryBytes: 33_554_432,
        unzippedBytes: 268_435_456,
        entries: 2_000,
        ratio: 100,
        logBytes: 2_097_152,
      },
      scheduleTickMs: 30_000,
    });
  });

  it('reads the cadence of the schedules, and refuses one under a second — plan 37, D-27', () => {
    expect(
      loadConfig(withChange({ RC_WORKFLOW_SCHEDULE_TICK_MS: '1000' })).workflow.scheduleTickMs,
    ).toBe(1_000);
    expect(() => loadConfig(withChange({ RC_WORKFLOW_SCHEDULE_TICK_MS: '999' }))).toThrow(
      /RC_WORKFLOW_SCHEDULE_TICK_MS/,
    );
    expect(() => loadConfig(withChange({ RC_WORKFLOW_SCHEDULE_TICK_MS: '300001' }))).toThrow(
      /RC_WORKFLOW_SCHEDULE_TICK_MS/,
    );
  });

  it('reads the ceilings of an import of runs, and refuses a ratio of zero — plan 33, D-07', () => {
    expect(
      loadConfig(withChange({ RC_WORKFLOW_RUN_IMPORT_MAX_RATIO: '5' })).workflow.runImports.ratio,
    ).toBe(5);
    expect(() => loadConfig(withChange({ RC_WORKFLOW_RUN_IMPORT_MAX_RATIO: '0' }))).toThrow(
      /RC_WORKFLOW_RUN_IMPORT_MAX_RATIO/,
    );
  });

  it('reads the ceilings of an export of many runs, and refuses one that is not a count — plan 33, S-45', () => {
    const config = loadConfig(
      withChange({
        RC_WORKFLOW_RUN_EXPORT_MAX_RUNS: '3',
        RC_WORKFLOW_RUN_EXPORT_MAX_BYTES: '4096',
      }),
    );

    expect(config.workflow.runExports).toEqual({ runs: 3, bytes: 4_096 });
    expect(() => loadConfig(withChange({ RC_WORKFLOW_RUN_EXPORT_MAX_RUNS: '0' }))).toThrow(
      /RC_WORKFLOW_RUN_EXPORT_MAX_RUNS/,
    );
    expect(() => loadConfig(withChange({ RC_WORKFLOW_RUN_EXPORT_MAX_BYTES: 'lots' }))).toThrow(
      /RC_WORKFLOW_RUN_EXPORT_MAX_BYTES/,
    );
  });

  it('reads the ceilings of an import of workflows, and refuses one below a kibibyte — D-30', () => {
    const config = loadConfig(
      withChange({
        RC_WORKFLOW_IMPORT_MAX_FILE_BYTES: '4096',
        RC_WORKFLOW_IMPORT_MAX_ALIASES: '0',
      }),
    );

    expect(config.workflow.imports).toMatchObject({ fileBytes: 4_096, aliases: 0 });
    expect(() => loadConfig(withChange({ RC_WORKFLOW_IMPORT_MAX_ZIP_BYTES: '10' }))).toThrow(
      /RC_WORKFLOW_IMPORT_MAX_ZIP_BYTES/,
    );
  });

  it('reads a cost ceiling in US$, and durations as written', () => {
    const config = loadConfig(
      withChange({
        RC_WORKFLOW_MAX_COST_USD: '12.5',
        RC_WORKFLOW_MAX_TIMEOUT: '1h30m',
        RC_WORKFLOW_HELD_TTL: '90m',
      }),
    );

    expect(config.workflow.ceilings.maxCostUsd).toBe(12.5);
    expect(config.workflow.ceilings.timeoutMs).toBe(90 * 60_000);
    expect(config.workflow.held.ttlMs).toBe(90 * 60_000);
  });

  it('sets no ceiling of time when empty, and still lets a question of a run outwait its holdFor — S-261', () => {
    const open = loadConfig(withChange({ RC_WORKFLOW_MAX_TIMEOUT: ' ' }));

    expect(open.workflow.ceilings.timeoutMs).toBeNull();
    expect(open.permission.workflowTimeoutMs).toBeGreaterThan(6 * 86_400_000);
  });

  it('refuses a depth of zero, a negative one and one that is not a number, naming the variable', () => {
    for (const value of ['0', '-1', 'deep']) {
      expect(() => loadConfig(withChange({ RC_WORKFLOW_MAX_DEPTH: value }))).toThrow(
        /RC_WORKFLOW_MAX_DEPTH/,
      );
    }
  });

  it('refuses a duration that is not one and a cost that is not positive', () => {
    expect(() => loadConfig(withChange({ RC_WORKFLOW_MAX_TIMEOUT: '5x' }))).toThrow(
      /RC_WORKFLOW_MAX_TIMEOUT/,
    );
    for (const value of ['0', '-3', 'lots']) {
      expect(() => loadConfig(withChange({ RC_WORKFLOW_MAX_COST_USD: value }))).toThrow(
        /RC_WORKFLOW_MAX_COST_USD/,
      );
    }
  });
});

describe('how often the box looks at its deadlines and reminders — plan 31, D-37', () => {
  it('reads milliseconds, a minute when absent, and nothing when off', () => {
    expect(loadConfig(withChange({ RC_DECISION_TICK_MS: '5000' })).decision.tickMs).toBe(5_000);
    expect(loadConfig(withChange({ RC_DECISION_TICK_MS: undefined })).decision.tickMs).toBe(60_000);
    expect(loadConfig(withChange({ RC_DECISION_TICK_MS: 'off' })).decision.tickMs).toBeNull();
  });

  it('refuses under a second, a fraction and a word that is not off', () => {
    for (const value of ['999', '0', '1500.5', 'never']) {
      expect(() => loadConfig(withChange({ RC_DECISION_TICK_MS: value }))).toThrow(
        ConfigurationError,
      );
    }
  });
});

describe('the SMTP server of the workflows — plan 37, B-05, D-27', () => {
  const SERVER = {
    RC_MAIL_SMTP_HOST: 'smtp.example.com',
    RC_MAIL_SMTP_PORT: '465',
    RC_MAIL_SMTP_SECURITY: 'tls',
    RC_MAIL_SMTP_USER: 'mailer',
    RC_MAIL_SMTP_PASSWORD_FILE: '/etc/remote-claude/smtp-password',
    RC_MAIL_FROM: 'Workflows <workflows@example.com>',
  };

  it('switches mail off with no host, the boot going on — S-11', () => {
    expect(loadConfig(complete).mail).toEqual({ smtp: null });
    expect(
      loadConfig(
        withChange({ RC_MAIL_SMTP_HOST: '   ', RC_MAIL_SMTP_PORT: '', RC_MAIL_SMTP_SECURITY: '' }),
      ).mail,
    ).toEqual({ smtp: null });
  });

  it('reads the server, its port, its protection, its user and the file of the password', () => {
    expect(loadConfig(withChange(SERVER)).mail).toEqual({
      smtp: {
        host: 'smtp.example.com',
        port: 465,
        security: 'tls',
        user: 'mailer',
        passwordFile: '/etc/remote-claude/smtp-password',
        from: 'Workflows <workflows@example.com>',
      },
    });
    expect(
      loadConfig(
        withChange({
          ...SERVER,
          RC_MAIL_SMTP_PORT: undefined,
          RC_MAIL_SMTP_SECURITY: undefined,
          RC_MAIL_SMTP_USER: '',
          RC_MAIL_SMTP_PASSWORD_FILE: '',
        }),
      ).mail.smtp,
    ).toMatchObject({ port: 587, security: 'starttls', user: null, passwordFile: null });
  });

  it('accepts no protection only for this machine — S-12', () => {
    for (const host of ['localhost', '127.0.0.1', '::1', '[::1]', 'LOCALHOST']) {
      expect(
        loadConfig(
          withChange({ ...SERVER, RC_MAIL_SMTP_HOST: host, RC_MAIL_SMTP_SECURITY: 'none' }),
        ).mail.smtp?.security,
      ).toBe('none');
    }
    expect(() => loadConfig(withChange({ ...SERVER, RC_MAIL_SMTP_SECURITY: 'none' }))).toThrow(
      /RC_MAIL_SMTP_SECURITY: none is accepted only for localhost/,
    );
  });

  it('refuses a server with no sender, a user with no password file, and words it does not know', () => {
    expect(() => loadConfig(withChange({ ...SERVER, RC_MAIL_FROM: '' }))).toThrow(
      /RC_MAIL_FROM: is required once RC_MAIL_SMTP_HOST is set/i,
    );
    expect(() =>
      loadConfig(withChange({ ...SERVER, RC_MAIL_SMTP_PASSWORD_FILE: undefined })),
    ).toThrow(/RC_MAIL_SMTP_PASSWORD_FILE: is required once RC_MAIL_SMTP_USER is set/i);
    expect(() => loadConfig(withChange({ ...SERVER, RC_MAIL_SMTP_SECURITY: 'ssl' }))).toThrow(
      ConfigurationError,
    );
    expect(() => loadConfig(withChange({ ...SERVER, RC_MAIL_SMTP_PORT: '70000' }))).toThrow(
      ConfigurationError,
    );
  });
});
