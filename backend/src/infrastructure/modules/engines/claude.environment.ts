import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { z } from 'zod';

import { CLAUDE_ENGINE } from '@adapter/outbound/engines/claude/claude-engine';
import { parseEnvironment } from '@remote-claude/config';
import type { EngineEnvironment, RawEnvironment } from '../../config/environment';
import type { EngineSettingsDeclaration } from '../../config/installation-settings/catalog';

/** The transports `git` itself knows — a scheme outside these is a typo, refused at boot (S-32). */
const GIT_TRANSPORTS = ['https', 'http', 'ssh', 'git', 'file'] as const;

/**
 * The variables only the engine `claude` reads (plan 28, B-37), validated at boot with the core's.
 * No default, like every variable of the backend.
 */
const claudeEnvironmentSchema = z.object({
  // The model a Claude session opens with when nobody chose one — the variable of before plan 28,
  // read as Claude's: a model is one engine's word.
  RC_SESSION_DEFAULT_MODEL: z.string().min(1),
  // The ceiling of the test of the connection, the one thing of plan 13 that spends quota (D-08).
  RC_MODEL_CHECK_MAX_BUDGET_USD: z.coerce.number().positive().max(1),
  // Where a marketplace plugin is downloaded to, per user — never `~/.claude`, never a path the
  // Claude CLI itself reads (plan 13, B-47, D-15). One directory per backend, outside the
  // allowlist's own roots on purpose: it is ours to write, never a folder a session browses.
  RC_PLUGIN_DOWNLOAD_DIR: z.string().min(1),
  // Where the synthetic local plugin of each user's skills is built, per user — never `~/.claude`
  // (plan 13, B-35, D-20): the one path the CLI itself reads it from, built and rebuilt by us.
  RC_SKILLS_PLUGIN_DIR: z.string().min(1),
  // The schemes a marketplace entry that points at another repository may use (plan 29, B-05,
  // D-04): the catalogue is somebody else's text, so its addresses are held to a list — and the
  // `git` that fetches them to the same one. Optional, `https` without it: a backend configured
  // before plan 29 boots unchanged.
  RC_PLUGIN_SOURCE_SCHEMES: z
    .string()
    .default('https')
    .transform((value) => value.split(',').map((scheme) => scheme.trim().toLowerCase()))
    .pipe(z.array(z.enum(GIT_TRANSPORTS)).min(1)),
});

/** What the extension of `claude` is configured with. */
export interface ClaudeSettings {
  readonly defaultModel: string;
  readonly modelCheck: { readonly maxBudgetUsd: number; readonly cwd: string };
  readonly pluginDownloadDir: string;
  readonly skillsPluginDir: string;
  /** The schemes another repository a marketplace entry names may use (plan 29, B-05). */
  readonly pluginSourceSchemes: readonly string[];
}

/**
 * Validates the variables of `claude`, or refuses to produce its settings.
 *
 * @throws {import('@remote-claude/config').ConfigurationError} listing every problem at once
 */
export function loadClaudeSettings(source: RawEnvironment): ClaudeSettings {
  const env = parseEnvironment(claudeEnvironmentSchema, source);

  return {
    defaultModel: env.RC_SESSION_DEFAULT_MODEL,
    // A folder of nobody's: the test reads no project and writes no transcript.
    modelCheck: { maxBudgetUsd: env.RC_MODEL_CHECK_MAX_BUDGET_USD, cwd: tmpdir() },
    // Absolute, as every folder of the core's configuration: `.env` writes them relative, and what
    // reads them refuses anything else — a marketplace's clone is checked as a workspace path, and
    // the skills plugin is handed to a CLI running in another folder. Resolved against the working
    // directory, where they have always landed, so nothing already downloaded is left behind.
    pluginDownloadDir: resolve(env.RC_PLUGIN_DOWNLOAD_DIR),
    skillsPluginDir: resolve(env.RC_SKILLS_PLUGIN_DIR),
    pluginSourceSchemes: [...new Set(env.RC_PLUGIN_SOURCE_SCHEMES)],
  };
}

/** The CLI's own variables: it reads them itself, so they are set by the environment alone. */
const CLI_GROUP = 'claudeCli';
const CLI_CONFIG_DIR = 'CLAUDE_CONFIG_DIR';
const CLI_ENABLE_TASKS = 'CLAUDE_CODE_ENABLE_TASKS';

/**
 * The variables of `claude` on the settings screen (ADR-033), each after the one it follows in
 * `.env.example`. A new variable of the engine enters here — see
 * docs/architecture/shared/14-installation-settings.md#criar-uma-variável-nova.
 */
const claudeSettings: EngineSettingsDeclaration = {
  lines: [
    {
      key: 'RC_MODEL_CHECK_MAX_BUDGET_USD',
      after: 'RC_SESSION_AUTO_COMPACT_WINDOW',
      group: 'sessions',
      apply: 'restart',
      fileReason: null,
      secret: false,
    },
    {
      key: 'RC_SESSION_DEFAULT_MODEL',
      after: 'RC_MODEL_CHECK_MAX_BUDGET_USD',
      group: 'sessions',
      apply: 'restart',
      fileReason: null,
      secret: false,
    },
    {
      key: 'RC_PLUGIN_DOWNLOAD_DIR',
      after: 'RC_SESSION_DEFAULT_MODEL',
      group: 'sessions',
      apply: 'restart',
      fileReason: null,
      secret: false,
    },
    {
      key: 'RC_SKILLS_PLUGIN_DIR',
      after: 'RC_PLUGIN_DOWNLOAD_DIR',
      group: 'sessions',
      apply: 'restart',
      fileReason: null,
      secret: false,
    },
    {
      key: 'RC_PLUGIN_SOURCE_SCHEMES',
      after: 'RC_SKILLS_PLUGIN_DIR',
      group: 'sessions',
      apply: 'restart',
      fileReason: null,
      secret: false,
    },
    {
      key: CLI_CONFIG_DIR,
      after: 'RC_WORKFLOW_RUN_LOG_MAX_BYTES',
      group: CLI_GROUP,
      apply: 'file',
      fileReason: 'stack',
      secret: false,
    },
    {
      key: CLI_ENABLE_TASKS,
      after: CLI_CONFIG_DIR,
      group: CLI_GROUP,
      apply: 'file',
      fileReason: 'stack',
      secret: false,
    },
  ],
  shape: claudeEnvironmentSchema.shape,
  // By the names of the lines above: `CLAUDE_CODE_ENABLE_TASKS` is declared commented out in
  // `.env.example` on purpose (left unset), and the catalogue test holds both lists equal.
  read: () =>
    Object.fromEntries(
      [CLI_CONFIG_DIR, CLI_ENABLE_TASKS].map((key) => [key, process.env[key]] as const),
    ),
};

/** The variables of `claude`, as the core validates them at boot. */
export const claudeEnvironment: EngineEnvironment = {
  engine: CLAUDE_ENGINE,
  settings: claudeSettings,
  load: (source) => ({ defaultModel: loadClaudeSettings(source).defaultModel }),
};

/** DI token of the {@link ClaudeSettings}. */
export const CLAUDE_SETTINGS = Symbol('ClaudeSettings');

/**
 * Drops a `CLAUDE_CONFIG_DIR` that is set to nothing — from the file the core loads at boot, or
 * exported by `pnpm dev`.
 *
 * `.env.example` declares it empty to mean "the default, `~/.claude`", and the core reads it that
 * way. **The Claude CLI does not**: it inherits the variable, takes the empty string for a
 * directory, finds no login there and answers every prompt with "Not logged in" as an ordinary
 * turn. The two halves also disagreed about which `.claude.json` is live, so the trust mark was
 * cleared in a file the CLI was not reading. Found by `pnpm test:e2e:live` (plan 04, F5).
 *
 * @param env the environment the CLI will inherit; a parameter so a test owns what it changes
 */
export function forgetEmptyClaudeConfigDir(env: NodeJS.ProcessEnv): void {
  if (env['CLAUDE_CONFIG_DIR']?.trim() === '') {
    delete env['CLAUDE_CONFIG_DIR'];
  }
}
