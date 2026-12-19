/**
 * What the local stack is made of: its compose project name, its ports, and the URLs those
 * ports produce.
 *
 * `start-local` and `run-e2e-local` differ in exactly one thing — the first uses the fixed ports
 * of docs/plans/00-bootstrap/README.md#portas (falling back to a free one for whichever is
 * already taken, see `resolveAvailablePorts`), the second always allocates random ones.
 * Everything downstream of that choice is the same, so it is described once, here, as a pure
 * function of the ports — with the one exception of the MCP secret key below, which has to exist
 * on disk before the backend can use it, not merely be named.
 */

import { generateKeyPairSync, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { repoRoot } from './paths.mjs';
import { findFreePort, isPortFree } from './ports.mjs';
import { marketplacesSection } from './e2e-marketplace.mjs';
import { ALLOWLIST_FILE } from './workspaces.mjs';

/**
 * Writes a fresh MCP secret key (plan 13, D-02) for the stack of `backendPort`, and answers its
 * path — base64 of 32 random bytes, mode `600`, the same shape `readMcpSecretKey` requires. Unlike
 * the push credential beside it in {@link ephemeralEnvironment}, a scenario of this suite does
 * store a server with a secret (plan 13, B-42), so the key has to be usable from the first
 * request, not merely configured.
 *
 * @param {number} backendPort
 * @returns {string}
 */
function mcpSecretKeyFile(backendPort) {
  const file = path.join(os.tmpdir(), `remote-claude-mcp-key-${String(backendPort)}`);
  fs.writeFileSync(file, randomBytes(32).toString('base64'), { mode: 0o600 });
  return file;
}

/** Compose project of the development stack. Ephemeral e2e runs use `<this>-e2e-<id>`. */
export const PROJECT_NAME = 'remote-claude';

/**
 * The compose project to act on.
 *
 * `COMPOSE_PROJECT_NAME` is Compose's own variable, honoured here rather than reinvented, and it
 * is what lets the suite bring up a throwaway copy of the stack without tearing down the
 * development one someone has running in another terminal.
 *
 * @param {NodeJS.ProcessEnv} env
 * @returns {string}
 */
export function projectName(env) {
  const configured = env['COMPOSE_PROJECT_NAME']?.trim();
  return configured === undefined || configured === '' ? PROJECT_NAME : configured;
}

/** Prefix shared by every project this repository creates, and the scope of every purge. */
export const PROJECT_PREFIX = 'remote-claude';

/**
 * Prefix of every throwaway stack an e2e run creates.
 *
 * It is the scope of the purge `run-e2e-local` does before it starts: narrow enough that the
 * development project — named exactly `remote-claude`, with no suffix — can never match it, and
 * wide enough that a run killed with SIGKILL last week is still cleaned up today.
 */
export const E2E_PROJECT_PREFIX = `${PROJECT_NAME}-e2e-`;

/**
 * Compose project of one ephemeral run.
 *
 * Unique per execution, which is what lets the suite run with `pnpm dev` up in another terminal,
 * and two suites run side by side in CI.
 *
 * **It carries the pid of the run that owns it** (plan 05, S-40). Every run purges what earlier
 * runs left behind before it starts, and a purge that went by the prefix alone would take down
 * the stack of a run still going beside it — a live run started while `verify:full` is in its e2e
 * gate, or two jobs on one self-hosted runner. With the owner in the name, "left
 * behind" means exactly what it says: owned by a process that is gone.
 *
 * @param {number | string} id something unique to this run — an allocated port, typically
 * @param {number} [ownerPid] the run that owns it
 * @returns {string}
 */
export function e2eProjectName(id, ownerPid = process.pid) {
  return `${E2E_PROJECT_PREFIX}${String(id)}-p${String(ownerPid)}`;
}

/**
 * The pid of the run that owns an e2e project, or `null` for a project that names none — one
 * created before projects carried their owner, which is left behind by definition.
 *
 * @param {string} project
 * @returns {number | null}
 */
export function projectOwner(project) {
  const match = /-p(\d+)$/.exec(project);
  return match === null ? null : Number(match[1]);
}

/**
 * The `sub` of the realm's `dev` user (infra/keycloak/realm-remote-claude.json) — the operator of
 * every stack this repository starts (plan 18, B-02). `approver` is deliberately not one.
 */
export const E2E_OPERATOR_SUB = '00000000-0000-4000-8000-000000000001';

/**
 * Credentials of the ephemeral database.
 *
 * Pinned rather than inherited from the developer's `.env`: compose reads that file on its own,
 * and a suite whose database name depends on who is running it is a suite that passes on one
 * machine and fails on another. They are the documented defaults of `.env.example`.
 */
export const E2E_POSTGRES = {
  user: 'remote_claude',
  password: 'remote_claude',
  db: 'remote_claude',
};

/**
 * @typedef {object} EphemeralEnvironment
 * @property {string} RC_POSTGRES_PORT
 * @property {string} RC_KEYCLOAK_PORT
 * @property {string} RC_BACKEND_PORT
 * @property {string} RC_WEB_PORT
 * @property {string} RC_KEYCLOAK_ADMIN
 * @property {string} RC_KEYCLOAK_ADMIN_PASSWORD
 * @property {string} RC_POSTGRES_USER
 * @property {string} RC_POSTGRES_PASSWORD
 * @property {string} RC_POSTGRES_DB
 * @property {string} DATABASE_URL
 * @property {string} OIDC_ISSUER
 * @property {string} OIDC_ADDITIONAL_ISSUERS
 * @property {string} OIDC_AUDIENCE
 * @property {string} OIDC_CLIENT_ID_WEB
 * @property {string} OIDC_CLIENT_ID_MOBILE
 * @property {string} OIDC_SCOPES
 * @property {string} NODE_ENV
 * @property {string} LOG_LEVEL
 * @property {string} RC_WORKSPACE_ALLOWLIST_FILE
 * @property {string} RC_PID_FILE
 * @property {string} RC_TERMINAL_STEP_UP_WINDOW_MS
 * @property {string} RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS
 * @property {string} RC_OPERATOR_SUBS
 * @property {string} RC_LOG_LEVEL_ELEVATED_WARN_MINUTES
 * @property {string} RC_TERMINAL_MAX_PER_USER
 * @property {string} RC_TERMINAL_MAX_CONCURRENT
 * @property {string} RC_TERMINAL_SCROLLBACK_LINES
 * @property {string} RC_TERMINAL_IDLE_TTL_MS
 * @property {string} RC_TERMINAL_DETACH_GRACE_MS
 * @property {string} RC_SESSION_MAX_CONCURRENT
 * @property {string} RC_SESSION_MIN_CONCURRENT
 * @property {string} RC_SESSION_MEMORY_FRACTION
 * @property {string} RC_SESSION_MEMORY_MB
 * @property {string} RC_SESSION_IDLE_TTL_MS
 * @property {string} RC_WS_MAX_FRAMES_PER_SECOND
 * @property {string} RC_WS_MAX_FRAME_BYTES
 * @property {string} RC_WS_MAX_ATTACHED_SESSIONS
 * @property {string} RC_SESSION_MAX_TURNS
 * @property {string} RC_SESSION_MAX_BUDGET_USD
 * @property {string} RC_MODEL_CHECK_MAX_BUDGET_USD
 * @property {string} RC_SESSION_DEFAULT_MODEL
 * @property {string} RC_PLUGIN_DOWNLOAD_DIR
 * @property {string} RC_SKILLS_PLUGIN_DIR
 * @property {string} RC_PLUGIN_SOURCE_SCHEMES
 * @property {string} RC_SESSION_DEFAULT_PERMISSION_MODE
 * @property {string} RC_PERMISSION_TIMEOUT_MS
 * @property {string} RC_QUESTION_TIMEOUT_MS
 * @property {string} RC_PERMISSION_EXTENSION_MS
 * @property {string} RC_PERMISSION_MAX_EXTENSIONS
 * @property {string} RC_PERMISSION_RULE_LIFETIME_MS
 * @property {string} RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS
 * @property {string} RC_PERMISSION_RULE_MAX_LIFETIME_MS
 * @property {string} RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS
 * @property {string} RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS
 * @property {string} RC_PERMISSION_RULE_RESTORE_WINDOW_MS
 * @property {string} RC_PUSH_ENDPOINT
 * @property {string} RC_PUSH_CREDENTIALS_FILE
 * @property {string} RC_PUSH_SCOPE
 * @property {string} RC_MCP_SECRET_KEY_FILE
 * @property {string} RC_CHECKPOINT_DIR
 * @property {string} RC_CHECKPOINT_MAX_FILE_BYTES
 * @property {string} RC_CHECKPOINT_MAX_STORE_BYTES
 * @property {string} RC_FILES_TREE_MAX_ENTRIES
 * @property {string} RC_FILES_LARGE_FILE_BYTES
 * @property {string} RC_FILES_MAX_EDIT_BYTES
 * @property {string} RC_FILES_COPY_MAX_ENTRIES
 * @property {string} RC_FILES_COPY_MAX_BYTES
 * @property {string} RC_FILES_DELETE_COUNT_CAP
 * @property {string} RC_FILES_WATCH_WINDOW_MS
 * @property {string} RC_FILES_WATCH_MAX_CHANGES
 * @property {string} RC_FILES_WATCH_MAX_PER_CONNECTION
 * @property {string} RC_FILES_WATCH_MAX_BUFFERED_BYTES
 * @property {string} RC_FILES_DOWNLOAD_MAX_BYTES
 * @property {string} RC_FILES_ARCHIVE_MAX_ENTRIES
 * @property {string} RC_FILES_UPLOAD_MAX_BYTES
 * @property {string} RC_FILES_UPLOAD_MAX_ENTRIES
 * @property {string} RC_FILES_UPLOAD_MAX_TOTAL_BYTES
 * @property {string} RC_FILES_HISTORY_DIR
 * @property {string} RC_FILES_HISTORY_MAX_FILE_BYTES
 * @property {string} RC_FILES_HISTORY_MAX_PER_FILE
 * @property {string} RC_FILES_HISTORY_MAX_STORE_BYTES
 * @property {string} RC_FILES_HISTORY_RETENTION_DAYS
 * @property {string} RC_FILES_HISTORY_MAX_BATCH_ENTRIES
 * @property {string} RC_RIPGREP_PATH
 * @property {string} RC_SEARCH_MAX_MATCHES
 * @property {string} RC_SEARCH_LOCATE_MAX_FILES
 * @property {string} RC_SEARCH_LOCATE_DEFAULT_RESULTS
 * @property {string} RC_SEARCH_LOCATE_MAX_RESULTS
 * @property {string} RC_SEARCH_LOCATE_CACHE_TTL_MS
 * @property {string} RC_SEARCH_PREVIEW_CONTEXT_CHARS
 * @property {string} RC_SEARCH_MAX_FILE_BYTES
 * @property {string} RC_SEARCH_MULTILINE_MAX_FILE_BYTES
 * @property {string} RC_SEARCH_MAX_CONCURRENT_PER_USER
 * @property {string} RC_SEARCH_TIMEOUT_MS
 * @property {string} RC_SEARCH_REPLACE_MAX_FILES
 * @property {string} RC_SEARCH_PROCESS_MAX_BYTES
 * @property {string} RC_TRANSCRIPT_ACTIVE_WINDOW_SECONDS
 * @property {string} RC_TRANSCRIPT_TOOL_RESULT_MAX_BYTES
 * @property {string} RC_TRANSCRIPT_IMAGE_MAX_BYTES
 * @property {string} RC_TRANSCRIPT_FOLLOW_ACTIVE_MS
 * @property {string} RC_TRANSCRIPT_FOLLOW_IDLE_MS
 * @property {string} RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION
 * @property {string} RC_TRANSCRIPT_FOLLOW_MAX
 * @property {string} RC_ATTACHMENT_MAX_BYTES
 * @property {string} RC_ATTACHMENT_TTL_SECONDS
 * @property {string} RC_ATTACHMENT_MEMORY_BYTES
 * @property {string} RC_CONTEXT_WARN_PERCENT
 * @property {string} RC_CONTEXT_DRAFT_WINDOW_TOKENS
 * @property {string} RC_CONTEXT_MAX_BYTES
 * @property {string} RC_AUDIT_RETENTION_DAYS
 * @property {string} RC_AUDIT_PURGE_INTERVAL_MS
 * @property {string} RC_DECISION_TICK_MS
 * @property {string} RC_WORKFLOW_SCHEDULE_TICK_MS
 * @property {string} RC_WORKFLOW_RUN_EXPORT_MAX_RUNS
 * @property {string} [CLAUDE_CONFIG_DIR]
 */

/**
 * The whole environment an ephemeral stack runs under.
 *
 * Everything downstream — compose, the backend, the Vite build, the browser — reads these and
 * nothing else, so the run is hermetic: no `.env` of the machine reaches it, and two runs on the
 * same machine share no port, no project and no volume.
 *
 * The named type above is not decoration: as a bare `Record<string, string>` every read of it
 * would be `string | undefined`, and the `?? ''` that silences that is a branch nothing can ever
 * take — an unreachable branch in the coverage report is a lie about what was tested.
 *
 * @param {StackPorts} ports
 * @param {{ claudeConfigDir?: string | null }} [options] where the CLI keeps its configuration.
 *   The hermetic run isolates it, so a test never edits somebody's own editor. `null` leaves the
 *   variable **unset**, which is what the live run needs: the login lives in the CLI's own default
 *   layout, and pointing the variable anywhere at all moves the place it looks for it.
 * @returns {EphemeralEnvironment}
 */
export function ephemeralEnvironment(ports, options = {}) {
  const urls = serviceUrls(ports);

  return {
    RC_POSTGRES_PORT: String(ports.postgres),
    RC_KEYCLOAK_PORT: String(ports.keycloak),
    RC_BACKEND_PORT: String(ports.backend),
    RC_WEB_PORT: String(ports.web),

    RC_KEYCLOAK_ADMIN: E2E_KEYCLOAK_ADMIN.username,
    RC_KEYCLOAK_ADMIN_PASSWORD: E2E_KEYCLOAK_ADMIN.password,

    RC_POSTGRES_USER: E2E_POSTGRES.user,
    RC_POSTGRES_PASSWORD: E2E_POSTGRES.password,
    RC_POSTGRES_DB: E2E_POSTGRES.db,
    DATABASE_URL: `postgresql://${E2E_POSTGRES.user}:${E2E_POSTGRES.password}@${urls.postgres}/${E2E_POSTGRES.db}`,

    OIDC_ISSUER: urls.realm,
    // The realm through the web's forwarding too, the origin the phone signs in through over
    // `adb reverse` (plan 10, D-15 and D-16). The provider writes the origin into `iss`, so the
    // backend lists both; the limits stack, on its own web port, lists its own. And the same web
    // by its loopback address: a second origin of the same server, which is how the app's suite
    // switches address and signs in again without a second stack (plan 10, B-30).
    OIDC_ADDITIONAL_ISSUERS: [urls.webRealm, issuerThrough(webLoopbackOrigin(ports.web))].join(','),
    OIDC_AUDIENCE: 'https://api.remote-claude.local',
    OIDC_CLIENT_ID_WEB: 'remote-claude-web',
    OIDC_CLIENT_ID_MOBILE: 'remote-claude-mobile',
    OIDC_SCOPES: 'openid profile email offline_access',

    NODE_ENV: 'test',
    LOG_LEVEL: 'debug',

    // Absolute, because the backend is started with its own package as the working directory and
    // a relative path would resolve against that instead of against the repository.
    // The shipped allowlist plus a `terminal:` section for `dev` and not `approver` (plan 12, B-23):
    // generated per run by `writeE2eAllowlist`, never the local copy `pnpm allowlist` writes.
    RC_WORKSPACE_ALLOWLIST_FILE: e2eAllowlistFile(ports),
    // Off: `pnpm allowlist` signals the backend of `pnpm dev` by its pid file, and a test stack
    // never writes one it could find — what a developer frees on their machine never reaches a
    // run (plan 06, S-59).
    RC_PID_FILE: 'off',

    // The floor (plan 12, D-02): short enough that a spec proving an expired window does not wait
    // minutes for it — the floor exists for exactly this, a test that needs less is a test whose
    // assumption is wrong, never a reason to go under it.
    RC_TERMINAL_STEP_UP_WINDOW_MS: '60000',
    // The ceiling (plan 17, D-12): approving a phone is a setup step of many specs, each signed in
    // once at its start, and a run on a loaded machine can take minutes between the two. The refusal
    // itself is proven in integration (S-133…S-139); its e2e, with a window that expires, runs on the
    // limits stack, where this window is at its floor (`LIMITS_STACK`, B-24, S-141).
    RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS: '900000',
    // Who operates the installation (plan 18, D-02): the realm's `dev` and not `approver`, so the
    // suite proves both sides — the operator reading the backend's log, and the user who is told why
    // not. The default of the product is nobody; a stack that left it out would prove only the second.
    RC_OPERATOR_SUBS: E2E_OPERATOR_SUB,
    // The floor (plan 18, D-06): a level raised for longer than a minute is a `warn` of the health —
    // the spec of the raised level waits that minute out rather than the product's hour (S-120).
    RC_LOG_LEVEL_ELEVATED_WARN_MINUTES: '1',
    // The ceiling (plan 12, D-06): the terminal spec opens a dozen shells in a minute, each living
    // out its grace after its page goes — the limit itself is proven in integration (S-38, S-76).
    RC_TERMINAL_MAX_PER_USER: '20',
    RC_TERMINAL_MAX_CONCURRENT: '20',
    RC_TERMINAL_SCROLLBACK_LINES: '1000',
    // Floors (plan 12, D-06), same reasoning as the step-up window above.
    RC_TERMINAL_IDLE_TTL_MS: '60000',
    RC_TERMINAL_DETACH_GRACE_MS: '10000',

    RC_SESSION_MAX_CONCURRENT: '10',
    RC_SESSION_MIN_CONCURRENT: '1',
    RC_SESSION_MEMORY_FRACTION: '0.5',
    RC_SESSION_MEMORY_MB: '256',
    RC_SESSION_IDLE_TTL_MS: '1800000',
    RC_SESSION_MAX_TURNS: '100',
    RC_SESSION_MAX_BUDGET_USD: '10',
    RC_MODEL_CHECK_MAX_BUDGET_USD: '0.05',
    RC_SESSION_DEFAULT_MODEL: 'claude-sonnet-5',
    // Where a marketplace plugin downloads to, per user (plan 13, B-47, D-15) — a folder of this
    // stack's own, like the checkpoints and the file history below.
    RC_PLUGIN_DOWNLOAD_DIR: path.join(
      os.tmpdir(),
      `remote-claude-plugins-${String(ports.backend)}`,
    ),
    // Where the synthetic skills plugin is built, per user (plan 13, B-35) — a folder of this
    // stack's own, the same pattern as RC_PLUGIN_DOWNLOAD_DIR above.
    RC_SKILLS_PLUGIN_DIR: path.join(
      os.tmpdir(),
      `remote-claude-skills-plugins-${String(ports.backend)}`,
    ),
    // The run's marketplace names a second repository over `file://` (plan 29, B-10): only this
    // stack allows it, so the suite never reaches the network.
    RC_PLUGIN_SOURCE_SCHEMES: 'https,file',
    RC_SESSION_DEFAULT_PERMISSION_MODE: 'default',

    // High on purpose: three scenarios overflow a 1,000-event replay buffer by sending frames, and
    // at the product's 20 a second that alone would be most of a minute each. The client of the
    // suite still paces itself by what `connection.ready` announces; a scenario about the rate limit
    // itself sets its own number (plan 05, B-06).
    RC_WS_MAX_FRAMES_PER_SECOND: '5000',
    RC_WS_MAX_FRAME_BYTES: '65536',
    RC_WS_MAX_ATTACHED_SESSIONS: '16',

    // Short, because an e2e that waits two minutes for a permission to expire is an e2e nobody
    // runs. The scenario that needs the deadline to pass says so; the others answer long before.
    RC_PERMISSION_TIMEOUT_MS: '5000',
    // A question is answered in several steps — the scenario that lets one run out waits for it.
    RC_QUESTION_TIMEOUT_MS: '15000',
    RC_PERMISSION_EXTENSION_MS: '10000',
    RC_PERMISSION_MAX_EXTENSIONS: '2',
    RC_PERMISSION_RULE_LIFETIME_MS: '600000',
    RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS: '3600000',
    RC_PERMISSION_RULE_MAX_LIFETIME_MS: '86400000',
    RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS: '7200000',
    RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS: '172800000',
    RC_PERMISSION_RULE_RESTORE_WINDOW_MS: '600000',

    // The CLI's configuration — the trust marks among it, and the login. The hermetic run keeps
    // it away from the developer's own, because the backend clears a directory's trust mark
    // before opening a session there and a run that did that to somebody's real `~/.claude.json`
    // would be a test editing their editor.
    //
    // The **live** run passes `null` and the variable is left out entirely. Setting it to
    // anything — even to the home directory — moves where the CLI looks for the login, and a CLI
    // that cannot find it answers "Not logged in" as a perfectly well-formed turn. That is a
    // green run that talked to nothing, and it is exactly what happened the first time.
    ...(options.claudeConfigDir === null
      ? {}
      : {
          CLAUDE_CONFIG_DIR:
            options.claudeConfigDir ??
            path.join(os.tmpdir(), `remote-claude-config-${String(ports.backend)}`),
        }),

    // A push provider that does not exist, deliberately. `.invalid` cannot resolve, so a run
    // that started notifying somebody would fail loudly rather than reach a real endpoint — and
    // the credential file is absent, which the backend treats as "not configured" without refusing
    // to start (02 · D-20). The hermetic web run replaces the three with `pushProviderDouble` below
    // (plan 17, B-26); the limits stack and the app's runs keep these.
    RC_PUSH_ENDPOINT: 'https://push.invalid/v1/messages:send',
    RC_PUSH_CREDENTIALS_FILE: path.join(
      os.tmpdir(),
      `remote-claude-push-${String(ports.backend)}.json`,
    ),
    RC_PUSH_SCOPE: 'https://push.invalid/auth',

    // The key MCP server secrets are encrypted with (plan 13, D-02) — a fresh one per run, unlike
    // the push credential above: the MCP suite does store a server with a secret (B-42), so the
    // key has to be real and readable from the first request, not merely configured.
    RC_MCP_SECRET_KEY_FILE: mcpSecretKeyFile(ports.backend),

    RC_CHECKPOINT_DIR: path.join(os.tmpdir(), `remote-claude-checkpoints-${String(ports.backend)}`),
    RC_CHECKPOINT_MAX_FILE_BYTES: '5242880',
    RC_CHECKPOINT_MAX_STORE_BYTES: '524288000',

    // The product's ceilings of the explorer and the editor (plan 07, D-04 and D-10).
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

    // Exporting many runs at once: two, so a suite can pass the ceiling with three (plan 33, B-29).
    RC_WORKFLOW_RUN_EXPORT_MAX_RUNS: '2',

    // The local history of this stack, in a folder of its own like the snapshots (plan 07, D-17).
    RC_FILES_HISTORY_DIR: path.join(
      os.tmpdir(),
      `remote-claude-file-history-${String(ports.backend)}`,
    ),
    RC_FILES_HISTORY_MAX_FILE_BYTES: '10485760',
    RC_FILES_HISTORY_MAX_PER_FILE: '50',
    RC_FILES_HISTORY_MAX_STORE_BYTES: '536870912',
    RC_FILES_HISTORY_RETENTION_DAYS: '30',
    RC_FILES_HISTORY_MAX_BATCH_ENTRIES: '1000',

    // The search engine (plan 11, D-06). The pinned binary, never an override.
    RC_RIPGREP_PATH: '',
    RC_SEARCH_MAX_MATCHES: '20000',
    RC_SEARCH_LOCATE_MAX_FILES: '200000',
    RC_SEARCH_LOCATE_DEFAULT_RESULTS: '50',
    RC_SEARCH_LOCATE_MAX_RESULTS: '200',
    RC_SEARCH_LOCATE_CACHE_TTL_MS: '10000',
    RC_SEARCH_PREVIEW_CONTEXT_CHARS: '250',
    RC_SEARCH_MAX_FILE_BYTES: '20971520',
    RC_SEARCH_MULTILINE_MAX_FILE_BYTES: '5242880',
    RC_SEARCH_MAX_CONCURRENT_PER_USER: '2',
    RC_SEARCH_TIMEOUT_MS: '15000',
    RC_SEARCH_REPLACE_MAX_FILES: '1000',
    RC_SEARCH_PROCESS_MAX_BYTES: '104857600',

    RC_TRANSCRIPT_ACTIVE_WINDOW_SECONDS: '120',
    RC_TRANSCRIPT_TOOL_RESULT_MAX_BYTES: '262144',
    RC_TRANSCRIPT_IMAGE_MAX_BYTES: '10485760',
    RC_TRANSCRIPT_FOLLOW_ACTIVE_MS: '1000',
    RC_TRANSCRIPT_FOLLOW_IDLE_MS: '10000',
    RC_TRANSCRIPT_FOLLOW_MAX_PER_CONNECTION: '4',
    RC_TRANSCRIPT_FOLLOW_MAX: '16',
    RC_ATTACHMENT_MAX_BYTES: '5242880',
    RC_ATTACHMENT_TTL_SECONDS: '3600',
    RC_ATTACHMENT_MEMORY_BYTES: '67108864',
    RC_CONTEXT_WARN_PERCENT: '25',
    RC_CONTEXT_DRAFT_WINDOW_TOKENS: '200000',
    RC_CONTEXT_MAX_BYTES: '8388608',

    // The floor, and the job **off**. The retention spec plants rows past the window and purges them
    // through `pnpm db purge`, the door it is testing; a job waking up a minute after boot would race
    // it for the same rows and the same lock, at a moment that depends on how fast the machine is.
    // The job itself is proved in the backend's own suites, at instants they choose.
    RC_AUDIT_RETENTION_DAYS: '90',
    RC_AUDIT_PURGE_INTERVAL_MS: 'off',

    // Every five seconds, not every minute: the spec of the deadline (plan 31, S-97) waits for a pass
    // with the screen open. The limits stack, over the same database, has the two jobs off.
    RC_DECISION_TICK_MS: '5000',

    // The floor (plan 37, D-18): a scheduled time the suite writes in the past (the schedules door of
    // the scripted backend) is found within a second, and a row unlooked-at for an hour is far past
    // the three passes and a minute that make a time missed. The limits stack looks at its ceiling.
    RC_WORKFLOW_SCHEDULE_TICK_MS: '1000',
  };
}

/**
 * The numbers of the **limits stack** — plan 05, F4.
 *
 * The scenarios of the limits are about the limits themselves, and the numbers the rest of the
 * suite needs are the opposite of theirs: a thirty-minute TTL no test waits out, a rate of five
 * thousand frames a second no client reaches, ten sessions nobody fills. So they get a backend of
 * their own, beside the main one, with these six settings tightened and everything else — the
 * database, the realm, the allowlist — shared:
 *
 * - **two sessions**, floor and ceiling both, so the ceiling is two on any machine and a test fills
 *   it in two steps rather than by finding out how much RAM the runner has;
 * - **twenty seconds idle**, so a session is reaped within a scenario (the reaper looks every
 *   quarter of it), and long enough that one being filled is not reaped under the test's feet;
 * - **twenty frames a second**, the product's own number, so the rate a client is refused at is the
 *   one a real installation refuses at;
 * - **a minute to answer a permission**, so a turn can stay open across the expiry of a credential;
 * - **a minute of recent sign-in to approve a phone**, the floor (plan 17, D-12), so the approval
 *   asked past it is refused within a scenario (S-141) — on the main stack it is the ceiling, since
 *   many specs approve a phone minutes after they signed in.
 *
 * Never used by the other specs: a TTL of twenty seconds on the main stack would reap sessions from
 * under any spec that paused, and a rate of twenty would make the three that overflow the replay
 * buffer take a minute each.
 */
export const LIMITS_STACK = {
  RC_SESSION_MAX_CONCURRENT: '2',
  RC_SESSION_MIN_CONCURRENT: '2',
  RC_SESSION_IDLE_TTL_MS: '20000',
  RC_WS_MAX_FRAMES_PER_SECOND: '20',
  RC_PERMISSION_TIMEOUT_MS: '60000',
  RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS: '60000',
  // Off: the main stack's backend owns the deadlines of the shared database. A pass here would close a
  // decision and announce it on this backend's bus, which no screen of the suite follows (31 · D-37).
  RC_DECISION_TICK_MS: 'off',
  // At its ceiling (plan 37, D-63): the main stack's backend owns the schedules of the shared database.
  // The variable has no `off`; five minutes between passes leaves a seeded time to the main one's
  // pass of every second, and the key of the trigger keeps a time from firing twice whichever looks.
  RC_WORKFLOW_SCHEDULE_TICK_MS: '300000',
};

/**
 * What the limits backend is started with on top of {@link limitsEnvironment} in a run with the
 * doubles of plan 37 (B-18): no double of its own — the main backend hosts them on their ports, and a
 * second one listening there would not start. Its mail still goes to the main one's double.
 */
export const NO_DELIVERY_DOUBLES = Object.freeze({
  RC_E2E_MAIL_DOUBLE_PORT: '',
  RC_E2E_WEBHOOK_RECEIVER_PORT: '',
});

/**
 * The two ports of the limits stack — its backend and its web. PostgreSQL and Keycloak are the
 * main stack's.
 *
 * @typedef {{ backend: number, web: number }} LimitsPorts
 */

/**
 * The environment of the limits stack: the ephemeral one, on its own two ports, with the limits
 * tightened.
 *
 * Its own ports move everything keyed on them — the CLI's configuration, the checkpoints, the push
 * credential path, the web origin the backend accepts — so the two backends share a database and a
 * realm and nothing else.
 *
 * @param {StackPorts} ports the main stack's
 * @param {LimitsPorts} limitsPorts
 * @returns {EphemeralEnvironment}
 */
export function limitsEnvironment(ports, limitsPorts) {
  return {
    ...ephemeralEnvironment({ ...ports, backend: limitsPorts.backend, web: limitsPorts.web }),
    ...LIMITS_STACK,
  };
}

/**
 * The administrator of the ephemeral Keycloak.
 *
 * Pinned, like the database's, rather than left to compose's default: the limits scenarios shorten
 * a client's token lifetime for the length of one test (S-44) and end a user's sessions at the
 * provider (S-79), and a suite that learnt the password from whichever `.env` was on the machine
 * would pass on one and fail on the next.
 */
export const E2E_KEYCLOAK_ADMIN = { username: 'admin', password: 'admin' };

/**
 * The `.env` the Playwright process reads, as text.
 *
 * Written by `run-e2e-local` and deleted by it, so the suite never has to be told where the stack
 * of this particular run ended up. It is a generated file: a stale copy is worse than none, which
 * is why the cleanup removes it even when the run failed.
 *
 * @param {StackPorts} ports
 * @param {{ claudeConfigDir?: string | null, limits?: LimitsPorts | null, marketplace?: { externalUrl: string, externalSha: string } | null }} [options]
 *   the same choice the environment was built with, the ports of the limits stack when this run
 *   has one, and the run's marketplace (plan 29, B-10) when it wrote one
 * @returns {string}
 */
export function e2eDotEnv(ports, options = {}) {
  const urls = serviceUrls(ports);
  const environment = ephemeralEnvironment(ports, options);
  const limits = options.limits ?? null;
  const marketplace = options.marketplace ?? null;

  /** @type {Record<string, string>} */
  const values = {
    RC_WEB_URL: urls.web,
    RC_BACKEND_URL: urls.backend,
    RC_WS_URL: `${urls.backend.replace(/^http/, 'ws')}/ws`,
    RC_KEYCLOAK_URL: urls.keycloak,
    RC_OIDC_ISSUER: urls.realm,
    // Where the realm lives on any origin of the stack — the app derives its issuer from the origin
    // it talks to and this path (plan 10, D-13).
    RC_OIDC_REALM_PATH: REALM_PATH,
    RC_OIDC_CLIENT_ID: environment.OIDC_CLIENT_ID_WEB,

    // The Flutter end reads the same file, and needs the two values the browser does not.
    RC_OIDC_CLIENT_ID_MOBILE: environment.OIDC_CLIENT_ID_MOBILE,
    RC_OIDC_SCOPES: environment.OIDC_SCOPES,

    // Where the backend of this run reads the CLI's configuration. The suite needs it to mark a
    // directory as trusted and to check the backend cleared the mark — the one behaviour that,
    // left alone, switches the human approval off in silence.
    RC_CLAUDE_CONFIG_DIR: environment.CLAUDE_CONFIG_DIR ?? claudeCliConfigDir(),

    // The backend's own log of this run. Only the live suite reads it, and for one line: the
    // warning the mapper writes when the SDK sends a variant this build has never seen.
    RC_BACKEND_LOG: BACKEND_LOG_FILE,

    // The database of this run. Read by the retention spec and by nothing else: rows ninety days
    // old cannot come through any door of the product — every writer stamps the present — so the
    // spec plants them, and then purges them through the one door that exists for that.
    RC_DATABASE_URL: environment.DATABASE_URL,

    // The provider's administrator, for the two limits scenarios that change what the provider
    // does — a shorter token (S-44), a session ended there (S-79). Nothing else reads it.
    RC_KEYCLOAK_ADMIN: environment.RC_KEYCLOAK_ADMIN,
    RC_KEYCLOAK_ADMIN_PASSWORD: environment.RC_KEYCLOAK_ADMIN_PASSWORD,

    // The limits stack, when the run has one. The live run does not: its suite is about the real
    // Claude, and a second backend would only be something more to start and nothing more to prove.
    ...(limits === null ? {} : limitsDotEnv(ports, limits)),

    // The second repository of the run's marketplace, and the commit its catalogue fixes — what the
    // install dialog has to say (plan 29, B-11).
    ...(marketplace === null
      ? {}
      : {
          RC_E2E_MARKETPLACE_EXTERNAL_URL: marketplace.externalUrl,
          RC_E2E_MARKETPLACE_EXTERNAL_SHA: marketplace.externalSha,
        }),
  };

  const body = Object.entries(values)
    .map(([name, value]) => `${name}=${value}`)
    .join('\n');

  return `# Written by scripts/run-e2e-local.mjs, and deleted when the run ends. Never commit it.\n${body}\n`;
}

/**
 * The addresses of the limits stack, as the suite reads them.
 *
 * @param {StackPorts} ports
 * @param {LimitsPorts} limits
 * @returns {Record<string, string>}
 */
function limitsDotEnv(ports, limits) {
  const urls = serviceUrls({ ...ports, backend: limits.backend, web: limits.web });

  return {
    RC_LIMITS_WEB_URL: urls.web,
    RC_LIMITS_BACKEND_URL: urls.backend,
    RC_LIMITS_WS_URL: `${urls.backend.replace(/^http/, 'ws')}/ws`,
  };
}

/**
 * Where this machine's Claude CLI keeps its configuration, by its own rules.
 *
 * `CLAUDE_CONFIG_DIR` when the developer set one, and `~/.claude` otherwise — which is where the
 * login is. Only the suite reads this; the backend of a live run is given no variable at all, so
 * that the CLI and the backend both fall back to the same defaults.
 *
 * @returns {string}
 */
export function claudeCliConfigDir() {
  const configured = process.env['CLAUDE_CONFIG_DIR'];

  return configured === undefined || configured === ''
    ? path.join(os.homedir(), '.claude')
    : configured;
}

/** Where the backend's log of an ephemeral run is written. Generated, and never committed. */
export const BACKEND_LOG_FILE = path.join(repoRoot, 'e2e', '.backend.log');

/** Services declared in docker-compose.yml, in start order. */
export const SERVICES = ['postgres', 'keycloak'];

/** Realm imported from infra/keycloak/realm-remote-claude.json. */
export const REALM = 'remote-claude';

/**
 * Where the realm lives on any origin that serves it: the provider's own port, or the web server
 * that forwards `/realms` to it (plan 10, D-13). The issuer is an origin plus this path.
 */
export const REALM_PATH = `/realms/${REALM}`;

/**
 * The origin of the web server on a port.
 *
 * What the browser opens, and — since the web forwards the API, the WebSocket and the realm in
 * local mode too (plan 10, D-16) — the one origin a phone reaches the whole stack through, with
 * `adb reverse` on this port.
 *
 * @param {number | string} port
 * @returns {string}
 */
export function webOrigin(port) {
  return `http://localhost:${String(port)}`;
}

/**
 * The same web server as {@link webOrigin}, by its loopback address rather than its name.
 *
 * Another origin of the same server — another `iss`, and on a device the same `adb reverse` — which
 * is what lets the app's suite prove a change of address end to end with one stack (plan 10, B-30).
 *
 * @param {number | string} port
 * @returns {string}
 */
export function webLoopbackOrigin(port) {
  return `http://127.0.0.1:${String(port)}`;
}

/**
 * The origin of the web dev server on the local network: what a phone on the same Wi-Fi talks
 * through, with no cable (plan 10, D-22).
 *
 * @param {string} lan this machine's address on the local network
 * @param {number} port
 * @returns {string}
 */
export function lanOrigin(lan, port) {
  return `http://${lan}:${String(port)}`;
}

/**
 * The issuer of the realm as seen through an origin that serves `/realms`.
 *
 * The provider has no fixed hostname and writes into `iss` the origin it was called through
 * (plan 10, B-25), so each origin is an issuer of its own.
 *
 * @param {string} origin without a trailing slash, as {@link webOrigin} returns it
 * @param {string} [realmPath] the path of the realm, {@link REALM_PATH} unless the `.env` names another
 * @returns {string}
 */
export function issuerThrough(origin, realmPath = REALM_PATH) {
  return `${origin}${realmPath}`;
}

/** An issuer without its trailing slash, the form two issuers are compared in. */
const bareIssuer = (/** @type {string} */ issuer) => issuer.replace(/\/$/, '');

/**
 * The environment of `pnpm dev` with the issuers seen through the web server accepted too.
 *
 * The phone signs in through the web's origin (plan 10, D-16) — `localhost` over `adb reverse`, or
 * this machine's address on the local network (D-23) — and the backend accepts an explicit list of
 * issuers (D-15, ADR-021). Each web issuer is derived from the port and the realm path of
 * `OIDC_ISSUER`, never written twice in `.env`, and **added** to whatever `OIDC_ADDITIONAL_ISSUERS`
 * already lists — once. An unreadable `OIDC_ISSUER` is left alone: the backend's own validation
 * names it better than this would.
 *
 * Pure and stable under repetition.
 *
 * @param {NodeJS.ProcessEnv} env
 * @param {number} webPort
 * @param {string | null} [lan] this machine's address on the local network, when it has one
 * @returns {NodeJS.ProcessEnv}
 */
export function withWebIssuer(env, webPort, lan = null) {
  const issuer = env['OIDC_ISSUER']?.trim() ?? '';
  if (!URL.canParse(issuer)) {
    return { ...env };
  }

  const realmPath = bareIssuer(new URL(issuer).pathname);
  const origins = [webOrigin(webPort), ...(lan === null ? [] : [lanOrigin(lan, webPort)])];
  const listed = (env['OIDC_ADDITIONAL_ISSUERS'] ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
  const known = new Set([issuer, ...listed].map(bareIssuer));
  const missing = origins
    .map((origin) => issuerThrough(origin, realmPath))
    .filter((web) => !known.has(bareIssuer(web)));

  return { ...env, OIDC_ADDITIONAL_ISSUERS: [...listed, ...missing].join(',') };
}

/** The hosts of this machine an address of the local stack may name. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * An address of the stack on this machine, moved from one port to another — or `null` when it names
 * another host or another port, which is somebody's own choice and stays as written.
 *
 * @param {string | undefined} address
 * @param {number} from the fixed port the address was written with
 * @param {number} to the port this run had to take instead
 * @param {number} schemeDefault the port of the scheme, for an address that names none
 * @returns {string | null}
 */
function movedAddress(address, from, to, schemeDefault) {
  if (address === undefined || !URL.canParse(address) || from === to) {
    return null;
  }
  const url = new URL(address);
  const port = url.port === '' ? schemeDefault : Number(url.port);
  if (!LOCAL_HOSTS.has(url.hostname) || port !== from) {
    return null;
  }
  url.port = String(to);
  return url.toString().replace(/\/$/, address.endsWith('/') ? '/' : '');
}

/**
 * The addresses of `.env` that name a port this run had to swap, moved with it: the database the
 * backend connects to (`DATABASE_URL`) and the issuer of the tokens (`OIDC_ISSUER`). Without this, a
 * busy 5432 or 8180 gives a stack whose backend dials the old port and refuses to start.
 *
 * @param {NodeJS.ProcessEnv} env
 * @param {StackPorts} before the ports `.env` asked for
 * @param {StackPorts} after the ports this run took
 * @returns {NodeJS.ProcessEnv}
 */
export function withMovedPorts(env, before, after) {
  const database = movedAddress(env['DATABASE_URL'], before.postgres, after.postgres, 5432);
  const issuer = movedAddress(env['OIDC_ISSUER'], before.keycloak, after.keycloak, 80);
  return {
    ...env,
    ...(database === null ? {} : { DATABASE_URL: database }),
    ...(issuer === null ? {} : { OIDC_ISSUER: issuer }),
  };
}

/** The fixed ports, and the variable that moves each one. Mirrors .env.example. */
export const PORT_VARIABLES = [
  { key: 'postgres', variable: 'RC_POSTGRES_PORT', fallback: 5432 },
  { key: 'keycloak', variable: 'RC_KEYCLOAK_PORT', fallback: 8180 },
  { key: 'backend', variable: 'RC_BACKEND_PORT', fallback: 3000 },
  { key: 'web', variable: 'RC_WEB_PORT', fallback: 5173 },
];

/**
 * @typedef {{ postgres: number, keycloak: number, backend: number, web: number }} StackPorts
 */

/**
 * The ports of the development stack, as the environment sets them.
 *
 * A variable holding something that is not a port is an error, not a reason to fall back to the
 * default: silently ignoring `RC_WEB_PORT=nope` and binding 5173 is how someone spends an hour
 * wondering why their setting has no effect.
 *
 * @param {NodeJS.ProcessEnv} env
 * @returns {StackPorts}
 * @throws {Error} when a variable is set to something that is not a valid port
 */
export function resolvePorts(env) {
  /** @type {Record<string, number>} */
  const ports = {};

  for (const { key, variable, fallback } of PORT_VARIABLES) {
    const raw = env[variable];

    if (raw === undefined || raw.trim() === '') {
      ports[key] = fallback;
      continue;
    }

    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1 || value > 65_535) {
      throw new Error(`${variable}="${raw}" is not a valid TCP port`);
    }

    ports[key] = value;
  }

  return /** @type {StackPorts} */ (/** @type {unknown} */ (ports));
}

/**
 * {@link resolvePorts}, with a free substitute for any of the four that is already taken — the
 * fixed ports of the plan are the point, so this only ever departs from them when binding the
 * fixed one would fail anyway.
 *
 * A swapped `web` or `backend` is invisible to `pnpm mobile:install`/`pnpm mobile:local`, which
 * resolve it on their own from `.env`, in a separate process — that is what {@link recordLocalPorts}
 * is for; `start-local` writes this run's actual ports there for them to read instead.
 *
 * @param {NodeJS.ProcessEnv} env mutated: a reassigned port's variable is set on it, so `compose` —
 *   which inherits this process's environment — binds the same port this returns
 * @returns {Promise<{ ports: StackPorts, reassigned: Map<string, number> }>}
 * @throws {Error} {@link resolvePorts}'s, when a variable already set is not a valid port
 */
export async function resolveAvailablePorts(env) {
  const ports = resolvePorts(env);
  const byKey = /** @type {Record<string, number>} */ (/** @type {unknown} */ (ports));

  const picks = await Promise.all(
    PORT_VARIABLES.map(async ({ key, variable }) => {
      if (await isPortFree(/** @type {number} */ (byKey[key]))) {
        return null;
      }
      return { key, variable, free: await findFreePort() };
    }),
  );

  /** @type {Map<string, number>} */
  const reassigned = new Map();
  for (const pick of picks) {
    if (pick === null) {
      continue;
    }
    byKey[pick.key] = pick.free;
    env[pick.variable] = String(pick.free);
    reassigned.set(pick.key, pick.free);
  }

  return { ports, reassigned };
}

/**
 * Where `start-local` writes the ports it actually bound, relative to the repository root — under
 * `.run/`, which git ignores. A port `resolveAvailablePorts` had to swap is otherwise invisible to
 * a process started later: this is how `pnpm mobile:install` and `pnpm mobile:local` find the real
 * `web` port instead of the plan's default (plan 10, D-22).
 */
export const LOCAL_PORTS_FILE = '.run/local-ports';

/**
 * Keeps the ports this run actually bound, for the next `pnpm mobile:install`/`pnpm mobile:local`.
 *
 * @param {string} file absolute path
 * @param {StackPorts} ports
 */
export function recordLocalPorts(file, ports) {
  const byKey = /** @type {Record<string, number>} */ (/** @type {unknown} */ (ports));
  const body = PORT_VARIABLES.map(({ key }) => `${key}=${String(byKey[key])}`).join('\n');

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${body}\n`);
}

/**
 * The ports the last `pnpm dev`/`pnpm dev:public` actually bound, or `null` — no file, or one
 * missing a port, or holding something that is not a valid one, which a hand or another tool wrote
 * and nobody should build an app against.
 *
 * @param {string} file absolute path
 * @returns {StackPorts | null}
 */
export function readRecordedPorts(file) {
  if (!fs.existsSync(file)) {
    return null;
  }

  const parsed = parseEnv(fs.readFileSync(file, 'utf8'));
  /** @type {Record<string, number>} */
  const ports = {};

  for (const { key } of PORT_VARIABLES) {
    const value = Number(parsed[key]);
    if (!Number.isInteger(value) || value < 1 || value > 65_535) {
      return null;
    }
    ports[key] = value;
  }

  return /** @type {StackPorts} */ (/** @type {unknown} */ (ports));
}

/**
 * The web port to build the app against: the `.env`'s `RC_WEB_PORT`, when set, else what the last
 * `pnpm dev` actually bound ({@link readRecordedPorts}), else the plan's fixed default — in that
 * order, because an explicit setting is a choice, and a stale record from a run that is not up any
 * more is still a better guess than the default it was itself a swap away from.
 *
 * @param {NodeJS.ProcessEnv} env
 * @param {number | null} recordedWebPort what {@link readRecordedPorts} found for `web`, or `null`
 * @returns {number}
 * @throws {Error} {@link resolvePorts}'s, when `RC_WEB_PORT` is set to something that is not a port
 */
export function resolveWebPort(env, recordedWebPort) {
  const explicit = (env['RC_WEB_PORT'] ?? '').trim() !== '';
  const fallback = resolvePorts(env).web;

  return explicit || recordedWebPort === null ? fallback : recordedWebPort;
}

/**
 * Where each part of the stack answers.
 *
 * `webRealm` is the same realm through the web server's forwarding — the issuer of a token the
 * phone signs in for through `adb reverse` (plan 10, D-16).
 *
 * @param {StackPorts} ports
 * @returns {{ postgres: string, keycloak: string, realm: string, discovery: string,
 *            backend: string, web: string, webRealm: string }}
 */
export function serviceUrls(ports) {
  const keycloak = `http://localhost:${String(ports.keycloak)}`;
  const realm = issuerThrough(keycloak);
  const web = webOrigin(ports.web);

  return {
    postgres: `localhost:${String(ports.postgres)}`,
    keycloak,
    realm,
    discovery: `${realm}/.well-known/openid-configuration`,
    backend: `http://localhost:${String(ports.backend)}`,
    web,
    webRealm: issuerThrough(web),
  };
}

/** The backend route the startup scripts poll; the only one with no authentication. */
export const HEALTH_PATH = '/health';

/** The path the backend's WebSocket gateway listens on. */
export const WS_PATH = '/ws';

/**
 * @typedef {object} BoardRow
 * @property {string} name what a human calls the service
 * @property {number} port the port published on this machine
 * @property {string} address where it answers
 * @property {[string, string][]} details secondary addresses, as label and value
 * @property {string} [workspace] the watch process it depends on, for the rows that have one
 */

/**
 * What the URL board of `pnpm dev` shows: every service, its port, and every address worth
 * typing into something.
 *
 * The database password is left out on purpose — the board is the part of the output people
 * paste into chats and issues.
 *
 * @param {StackPorts} ports
 * @param {{ env?: NodeJS.ProcessEnv, lan?: string | null, origin?: string | null }} [options]
 *   `lan` is the address a phone reaches the backend through, or null when there is none;
 *   `origin` is the public one of `pnpm dev:public`, through which the web forwards the API, the
 *   socket and the login — the admin console stays out (plan 20, D-06)
 * @returns {BoardRow[]}
 */
export function boardRows(ports, options = {}) {
  const env = options.env ?? {};
  const urls = serviceUrls(ports);
  const user = env['RC_POSTGRES_USER'] ?? E2E_POSTGRES.user;
  const db = env['RC_POSTGRES_DB'] ?? E2E_POSTGRES.db;
  const ws = `${urls.backend.replace(/^http/, 'ws')}${WS_PATH}`;

  /** @type {[string, string][]} */
  const backendDetails = [
    ['health', `${urls.backend}${HEALTH_PATH}`],
    ['WebSocket', ws],
  ];

  /** @type {[string, string][]} */
  const webDetails = [];

  if (options.lan !== undefined && options.lan !== null) {
    backendDetails.push(['network', `http://${options.lan}:${String(ports.backend)}`]);
    webDetails.push(['network', lanOrigin(options.lan, ports.web)]);
  }

  /** @type {[string, string][]} */
  const keycloakDetails = [
    ['admin console', `${urls.keycloak}/admin`],
    ['OIDC issuer', urls.realm],
  ];

  if (options.origin !== undefined && options.origin !== null) {
    const origin = options.origin;
    keycloakDetails.push(['public issuer', issuerThrough(origin)]);
    backendDetails.push(
      ['public API', `${origin}/api`],
      ['public health', `${origin}/api${HEALTH_PATH}`],
      ['public WebSocket', `${origin.replace(/^http/, 'ws')}${WS_PATH}`],
    );
    webDetails.push(['public', origin]);
  }

  return [
    {
      name: 'PostgreSQL',
      port: ports.postgres,
      address: `postgresql://${user}@${urls.postgres}/${db}`,
      details: [],
    },
    {
      name: 'Keycloak',
      port: ports.keycloak,
      address: urls.keycloak,
      details: keycloakDetails,
    },
    {
      name: 'Backend',
      port: ports.backend,
      address: urls.backend,
      details: backendDetails,
      workspace: 'backend',
    },
    { name: 'Web', port: ports.web, address: urls.web, details: webDetails, workspace: 'web' },
  ];
}

/**
 * Who the terminal is on for in a run (plan 12, B-23): `dev` of
 * infra/keycloak/realm-remote-claude.json, and **not** `approver` — both halves of the refusal on the
 * same stack, without restarting it. The shipped allowlist itself keeps the terminal off (D-01).
 */
export const E2E_TERMINAL_USERS = ['00000000-0000-4000-8000-000000000001'];

/**
 * Where a run's allowlist lives. Keyed by the database port, which the main and the limits stack
 * share — so both backends read the one file.
 *
 * @param {StackPorts} ports
 * @returns {string}
 */
export function e2eAllowlistFile(ports) {
  return path.join(os.tmpdir(), `remote-claude-e2e-allowlist-${String(ports.postgres)}.yaml`);
}

/**
 * A run's allowlist: the shipped file as it is, the terminal section after it, and the run's
 * marketplaces (plan 29, B-10) and webhooks (plan 37, B-18), when it has any.
 *
 * @param {string} shipped the text of infra/workspace-allowlist.yaml
 * @param {readonly string[]} [users]
 * @param {readonly { name: string, url: string }[]} [marketplaces]
 * @param {readonly E2eWebhookEntry[]} [webhooks]
 * @returns {string}
 */
export function e2eAllowlistText(
  shipped,
  users = E2E_TERMINAL_USERS,
  marketplaces = [],
  webhooks = [],
) {
  return `${shipped.trimEnd()}\n\n# Generated for one e2e run (plan 12, B-23) — the terminal on for \`dev\` only.\nterminal:\n  users:\n${users.map((user) => `    - ${user}`).join('\n')}\n${marketplacesSection(marketplaces)}${webhooksSection(webhooks)}`;
}

/**
 * Writes a run's allowlist before the backend comes up.
 *
 * @param {string} file where {@link e2eAllowlistFile} says
 * @param {string} [shippedFile]
 * @param {readonly { name: string, url: string }[]} [marketplaces] the run's own (plan 29, B-10)
 * @param {readonly E2eWebhookEntry[]} [webhooks] the run's receiver (plan 37, B-18)
 */
export function writeE2eAllowlist(
  file,
  shippedFile = ALLOWLIST_FILE,
  marketplaces = [],
  webhooks = [],
) {
  fs.writeFileSync(
    file,
    e2eAllowlistText(
      fs.readFileSync(shippedFile, 'utf8'),
      E2E_TERMINAL_USERS,
      marketplaces,
      webhooks,
    ),
  );
}

/**
 * File settings of the `.env` that are written relative to the repository root.
 *
 * The two secret files live in `.secrets/` at the root, beside the `.env` that names them: left
 * relative, the backend looked them up under `backend/.secrets/`, and "Logs and diagnostics" said
 * push was not configured with the credential right there (plan 16, after the close). The data
 * folders (`RC_CHECKPOINT_DIR` and the like) stay out on purpose: they have always landed under
 * `backend/`, and resolving them here would leave what is already there behind.
 */
export const REPO_RELATIVE_PATHS = [
  'RC_WORKSPACE_ALLOWLIST_FILE',
  'RC_PID_FILE',
  'RC_PUSH_CREDENTIALS_FILE',
  'RC_MCP_SECRET_KEY_FILE',
];

/**
 * The environment the watch processes of `pnpm dev` are started with.
 *
 * `.env` writes its paths relative to the repository, and the backend runs from its own folder:
 * passed through as they are, `./infra/…` would be looked up under `backend/infra/…`. The
 * ephemeral stack avoids the same trap by writing absolute paths; this does it for the `.env`.
 *
 * @param {NodeJS.ProcessEnv} env
 * @param {string} [root]
 * @returns {NodeJS.ProcessEnv}
 */
export function watchEnvironment(env, root = repoRoot) {
  /** @type {NodeJS.ProcessEnv} */
  const resolved = { ...env };

  for (const key of REPO_RELATIVE_PATHS) {
    const value = env[key]?.trim();

    if (value !== undefined && value !== '') {
      resolved[key] = path.resolve(root, value);
    }
  }

  return resolved;
}

/**
 * Loads `.env` into `process.env`, if it exists.
 *
 * Compose reads `.env` on its own; node does not. Without this the script would print 5432 in
 * the URL board while compose published the port the file asks for.
 *
 * @param {string} rootDir
 * @returns {boolean} whether a file was loaded
 */
export function loadDotEnv(rootDir) {
  const file = path.join(rootDir, '.env');
  if (!fs.existsSync(file)) {
    return false;
  }

  process.loadEnvFile(file);
  return true;
}

/**
 * A workspace that can be started in watch mode, or the reason it cannot.
 *
 * The backend and the web front arrive in later phases of the bootstrap plan (F3 and F4). Until
 * they do, `pnpm dev` still has a job — the infrastructure half — and says which halves are not
 * built yet instead of failing on a missing directory.
 *
 * @param {string} rootDir
 * @param {string} workspace
 * @returns {{ ready: boolean, reason?: string }}
 */
export function workspaceStatus(rootDir, workspace) {
  const manifest = path.join(rootDir, workspace, 'package.json');

  if (!fs.existsSync(manifest)) {
    return { ready: false, reason: 'not created yet' };
  }

  const parsed = /** @type {{ scripts?: Record<string, string> }} */ (
    JSON.parse(fs.readFileSync(manifest, 'utf8'))
  );

  return parsed.scripts?.['dev'] === undefined
    ? { ready: false, reason: 'has no `dev` script' }
    : { ready: true };
}

/** Deep link the provider sends the mobile app back to, as the realm registers it. */
export const MOBILE_REDIRECT_URL = 'br.com.remoteclaude.app://oauth/callback';

/** The push settings the real-push run takes from the repository `.env`, and nothing else. */
export const REAL_PUSH_KEYS = ['RC_PUSH_ENDPOINT', 'RC_PUSH_CREDENTIALS_FILE', 'RC_PUSH_SCOPE'];

/**
 * How long a permission waits in the real-push run.
 *
 * The hermetic suite gives five seconds, because nothing there travels further than this machine.
 * A real notification goes through the provider, reaches the phone, and is tapped by the test — a
 * round trip of seconds that five would turn into a race the deadline wins.
 */
export const REAL_PUSH_PERMISSION_TIMEOUT_MS = '60000';

/**
 * The overrides that turn the hermetic stack into the one that really notifies — plan 02, D-26.
 *
 * Only the push settings are read from the `.env`, and only for this run: everything else stays as
 * hermetic as the default suite, so a real notification is the one thing this run adds. The
 * credential path is resolved against the repository, since the backend runs from its own folder.
 *
 * @param {string} dotEnvText the contents of the repository `.env`
 * @param {{ root?: string, exists?: (file: string) => boolean }} [options]
 * @returns {{ env: Record<string, string> } | { problem: string }}
 */
export function realPushEnvironment(dotEnvText, options = {}) {
  const root = options.root ?? repoRoot;
  const exists = options.exists ?? fs.existsSync;
  const parsed = parseEnv(dotEnvText);

  const missing = REAL_PUSH_KEYS.filter((key) => (parsed[key] ?? '').trim() === '');
  if (missing.length > 0) {
    return { problem: `the .env does not set ${missing.join(', ')}` };
  }

  const endpoint = String(parsed['RC_PUSH_ENDPOINT']);
  if (new URL(endpoint).hostname.endsWith('.invalid')) {
    return { problem: `RC_PUSH_ENDPOINT in the .env still points at ${endpoint}` };
  }

  const credentials = path.resolve(root, String(parsed['RC_PUSH_CREDENTIALS_FILE']));
  if (!exists(credentials)) {
    return { problem: `the push credential file does not exist: ${credentials}` };
  }

  return {
    env: {
      RC_PUSH_ENDPOINT: endpoint,
      RC_PUSH_CREDENTIALS_FILE: credentials,
      RC_PUSH_SCOPE: String(parsed['RC_PUSH_SCOPE']),
      RC_PERMISSION_TIMEOUT_MS: REAL_PUSH_PERMISSION_TIMEOUT_MS,
    },
  };
}

/** Where the scripted backend serves its push provider double (`backend/test/e2e/push-provider-double.ts`). */
export const PUSH_DOUBLE_PATH = '/e2e/push-provider';

/**
 * The push settings of the hermetic **web** run (plan 17, B-26): the backend's own push code — the
 * credential read, the assertion signed and exchanged, the body built and posted — against the
 * double the scripted backend serves beside it, so a test notification is proven to reach a provider
 * and what crossed is read back, without anything leaving this machine.
 *
 * The credential is a real one in shape — a fresh RSA key, mode `600` —, with its `token_uri` at the
 * double. The app's runs keep `.invalid` (or the real provider, with `--push`): an emulator handing
 * the backend a token would otherwise start "delivering" to a double nobody asked about.
 *
 * @param {number} backendPort the backend that serves the double — the main stack's
 * @param {string} [dir] where the credential file goes
 * @returns {{ RC_PUSH_ENDPOINT: string, RC_PUSH_CREDENTIALS_FILE: string, RC_PUSH_SCOPE: string }}
 */
export function pushProviderDouble(backendPort, dir = os.tmpdir()) {
  const provider = `http://127.0.0.1:${String(backendPort)}${PUSH_DOUBLE_PATH}`;
  const file = path.join(dir, `remote-claude-push-double-${String(backendPort)}.json`);
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const credential = {
    client_email: 'e2e-push@remote-claude.test',
    private_key: privateKey,
    token_uri: `${provider}/token`,
  };
  fs.writeFileSync(file, JSON.stringify(credential), { mode: 0o600 });

  return {
    RC_PUSH_ENDPOINT: `${provider}/send`,
    RC_PUSH_CREDENTIALS_FILE: file,
    RC_PUSH_SCOPE: `${provider}/scope`,
  };
}

/**
 * The login of the SMTP double (plan 37, B-18) — a fake, for a server that exists only in the scripted
 * backend of a run, on loopback. The password reaches the backend as a **file**, never on a command
 * line (`NEVER_ON_COMMAND_LINE`); `.gitleaks.toml` allows the literal.
 */
export const E2E_SMTP_LOGIN = Object.freeze({
  user: 'e2e-mail',
  password: 'e2e-smtp-double-password',
});

/** The sender of every mail of a run. */
export const E2E_MAIL_FROM = 'Workflows <workflows@remote-claude.test>';

/**
 * The mail settings of a run that is not live (plan 37, B-18): the installation's SMTP server is the
 * double the scripted backend serves in its own process on `smtpPort` (`RC_E2E_MAIL_DOUBLE_PORT`),
 * `none` on loopback, with a login whose password is in a file of mode `600`. The `RC_MAIL_*` reach
 * the backend by `--set` (`computedSettings`), so a server stored on the settings screen never wins
 * over the double; the password file's path is not a secret, its contents are.
 *
 * @param {number} smtpPort a free port of this run
 * @param {string} [dir] where the password file goes
 * @returns {{ RC_MAIL_SMTP_HOST: string, RC_MAIL_SMTP_PORT: string, RC_MAIL_SMTP_SECURITY: string,
 *   RC_MAIL_SMTP_USER: string, RC_MAIL_SMTP_PASSWORD_FILE: string, RC_MAIL_FROM: string,
 *   RC_E2E_MAIL_DOUBLE_PORT: string }}
 */
export function mailProviderDouble(smtpPort, dir = os.tmpdir()) {
  const file = path.join(dir, `remote-claude-e2e-smtp-password-${String(smtpPort)}`);
  fs.writeFileSync(file, `${E2E_SMTP_LOGIN.password}\n`, { mode: 0o600 });

  return {
    RC_MAIL_SMTP_HOST: '127.0.0.1',
    RC_MAIL_SMTP_PORT: String(smtpPort),
    RC_MAIL_SMTP_SECURITY: 'none',
    RC_MAIL_SMTP_USER: E2E_SMTP_LOGIN.user,
    RC_MAIL_SMTP_PASSWORD_FILE: file,
    RC_MAIL_FROM: E2E_MAIL_FROM,
    RC_E2E_MAIL_DOUBLE_PORT: String(smtpPort),
  };
}

/**
 * The webhook of a run (plan 37, B-18): the receiver the scripted backend serves on loopback, listed
 * for the realm's two users with one fixed header read from a file — the secret a call carries and the
 * settings screen never shows. `.gitleaks.toml` allows the literal.
 */
export const E2E_WEBHOOK = Object.freeze({
  label: 'E2E receiver',
  pathPrefix: '/hooks/',
  header: 'X-E2E-Secret',
  secret: 'e2e-webhook-double-secret',
  users: Object.freeze([
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
  ]),
});

/**
 * One entry of the `webhooks:` section of a run's allowlist.
 *
 * @typedef {{ label: string, origin: string, pathPrefix: string, users: readonly string[],
 *   headers: Readonly<Record<string, { file: string }>> }} E2eWebhookEntry
 */

/**
 * The receiver of a run: `http` on `127.0.0.1` — the only host `http` is accepted for (D-10) —, its
 * entry for the allowlist, and the file of its secret header, mode `600`.
 *
 * @param {number} receiverPort a free port of this run
 * @param {string} [dir] where the secret file goes
 * @returns {{ environment: Record<string, string>, entry: E2eWebhookEntry, secretFile: string }}
 */
export function webhookReceiverDouble(receiverPort, dir = os.tmpdir()) {
  const secretFile = path.join(dir, `remote-claude-e2e-webhook-secret-${String(receiverPort)}`);
  fs.writeFileSync(secretFile, E2E_WEBHOOK.secret, { mode: 0o600 });

  return {
    environment: { RC_E2E_WEBHOOK_RECEIVER_PORT: String(receiverPort) },
    entry: {
      label: E2E_WEBHOOK.label,
      origin: `http://127.0.0.1:${String(receiverPort)}`,
      pathPrefix: E2E_WEBHOOK.pathPrefix,
      users: E2E_WEBHOOK.users,
      headers: { [E2E_WEBHOOK.header]: { file: secretFile } },
    },
    secretFile,
  };
}

/**
 * The `webhooks:` section of a run's allowlist — nothing when the run has none.
 *
 * @param {readonly E2eWebhookEntry[]} webhooks
 * @returns {string}
 */
export function webhooksSection(webhooks) {
  if (webhooks.length === 0) {
    return '';
  }
  const entries = webhooks.map((entry) =>
    [
      `  - label: ${JSON.stringify(entry.label)}`,
      `    origin: ${entry.origin}`,
      `    pathPrefix: ${entry.pathPrefix}`,
      '    users:',
      ...entry.users.map((user) => `      - ${user}`),
      '    headers:',
      ...Object.entries(entry.headers).map(
        ([name, value]) => `      ${name}: { file: ${JSON.stringify(value.file)} }`,
      ),
    ].join('\n'),
  );
  return `\n# The receiver of the run (plan 37, B-18).\nwebhooks:\n${entries.join('\n')}\n`;
}

/**
 * The defines the app is compiled with that come straight from `e2e/.env`, and the variable each
 * is read from. A value missing there is compiled in empty — never as the text "undefined".
 *
 * The app talks through **one origin** (plan 10, D-13): the web server of the stack, which forwards
 * the API, the socket and the login, reached through `adb reverse` — the internal address. The
 * external one is empty here: the e2e stack has no public origin. The last four are for the limits
 * scenarios: the origin of the limits stack, and the provider's administrator. Compiled in like
 * everything else, because on a device there is no `e2e/.env` to read them from.
 */
const DART_DEFINES_FROM_DOT_ENV = {
  RC_INTERNAL_URL: 'RC_WEB_URL',
  RC_EXTERNAL_URL: 'RC_EXTERNAL_URL',
  RC_OIDC_REALM_PATH: 'RC_OIDC_REALM_PATH',
  RC_OIDC_CLIENT_ID: 'RC_OIDC_CLIENT_ID_MOBILE',
  RC_OIDC_SCOPES: 'RC_OIDC_SCOPES',
  RC_LIMITS_ORIGIN: 'RC_LIMITS_WEB_URL',
  RC_KEYCLOAK_URL: 'RC_KEYCLOAK_URL',
  RC_KEYCLOAK_ADMIN: 'RC_KEYCLOAK_ADMIN',
  RC_KEYCLOAK_ADMIN_PASSWORD: 'RC_KEYCLOAK_ADMIN_PASSWORD',
};

/**
 * The `--dart-define` arguments the Flutter end-to-end run is compiled with.
 *
 * Flutter has no `.env` at runtime: a value that is not compiled in does not exist on the device.
 * The scenario travels the same way and for the same reason — on a real device there is no
 * repository to read `e2e/scenarios/` from, so the runner reads it here and compiles it in.
 *
 * @param {Record<string, string>} env the values of `e2e/.env`, already loaded
 * @param {string} scenario the shared scenario, as JSON
 * @param {string} appVersion reported in the handshake and in every log line
 * @returns {string[]}
 */
export function dartDefines(env, scenario, appVersion) {
  /** @type {Record<string, string>} */
  const defines = {
    ...Object.fromEntries(
      Object.entries(DART_DEFINES_FROM_DOT_ENV).map(([define, key]) => [define, env[key] ?? '']),
    ),
    RC_OIDC_REDIRECT_URL: MOBILE_REDIRECT_URL,
    RC_APP_VERSION: appVersion,
    RC_SCENARIO: scenario,
  };

  return defineArgs(defines);
}

/**
 * Values as `--dart-define` arguments, two per value: the flag, then `NAME=value`.
 *
 * Two arguments and never one `--dart-define=NAME=value` string: the scopes hold spaces, and a
 * single string is one more thing a shell on the way could split.
 *
 * @param {Record<string, string>} defines
 * @returns {string[]}
 */
export function defineArgs(defines) {
  return Object.entries(defines).flatMap(([name, value]) => ['--dart-define', `${name}=${value}`]);
}
