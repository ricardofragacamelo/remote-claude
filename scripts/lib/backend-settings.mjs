/**
 * What a script that starts the backend hands it on the command line (ADR-033).
 *
 * The backend takes a value from, highest first: its command line (`--set KEY=VALUE`), what the
 * settings screen stored in the database, the environment, the code's default. A script that
 * **computes** a value for this run — a free port, an issuer reached through another origin, the
 * allowlist copy of this machine, the double of the push provider — passes it with `--set`, so a
 * value somebody stored on the screen never wins over what this run needs. Values the script only
 * read from `.env` stay in the environment, below what the screen stored, as they should.
 *
 * Secrets never go on a command line: any user of the machine reads it in `ps`. They do not need to
 * — every secret is set by the environment alone, and nothing stored can win over it.
 *
 * See docs/architecture/shared/14-installation-settings.md.
 */

import fs from 'node:fs';
import path from 'node:path';

import { declaredVariables } from './env-example.mjs';
import { repoRoot } from './paths.mjs';

/**
 * The variables whose value never goes on a command line — the secrets of the catalogue of the
 * backend. `test/unit/backend-settings.spec.mjs` keeps the two lists equal.
 */
export const NEVER_ON_COMMAND_LINE = Object.freeze([
  'DATABASE_URL',
  'RC_POSTGRES_PASSWORD',
  'RC_KEYCLOAK_ADMIN_PASSWORD',
]);

/** Every variable `.env.example` declares — the catalogue of the backend has the same ones. */
export function catalogueVariables(root = repoRoot) {
  return declaredVariables(fs.readFileSync(path.join(root, '.env.example'), 'utf8'));
}

/**
 * The `--set` of every variable the script computed for this run: declared, not a secret, and
 * different in the environment it built from the one it started with.
 *
 * @param {Readonly<Record<string, string | undefined>>} started the environment the script began with
 * @param {Readonly<Record<string, string | undefined>>} built the environment it hands the backend
 * @param {ReadonlySet<string>} declared
 * @returns {string[]} `--set KEY=VALUE` pairs, sorted by variable
 */
export function computedSettings(started, built, declared) {
  return [...declared]
    .filter((key) => !NEVER_ON_COMMAND_LINE.includes(key))
    .filter((key) => built[key] !== undefined && built[key] !== started[key])
    .sort()
    .flatMap((key) => ['--set', `${key}=${String(built[key])}`]);
}

/**
 * The arguments of a `pnpm --filter ./backend <script>` that hands the backend `settings`: after a
 * `--`, so pnpm passes them on instead of reading them as its own.
 *
 * @param {readonly string[]} head `['--filter', './backend', 'dev']` and the like
 * @param {readonly string[]} settings `--set` pairs and `--env-only`, in order
 * @returns {string[]}
 */
export function backendCommand(head, settings) {
  return settings.length === 0 ? [...head] : [...head, '--', ...settings];
}

/**
 * Takes the backend's own options out of a script's arguments — `--set KEY=VALUE` (or
 * `--set=KEY=VALUE`), `--env-only` and the `--` pnpm leaves —, so `pnpm dev -- --set X=1` reaches the
 * backend and the script reads the rest.
 *
 * @param {readonly string[]} argv
 * @returns {{ settings: string[], rest: string[], problem: string | null }}
 */
export function splitBackendOptions(argv) {
  /** @type {string[]} */
  const settings = [];
  /** @type {string[]} */
  const rest = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = String(argv[index]);
    if (arg === '--set') {
      const value = argv[index + 1];
      if (value === undefined) {
        return { settings, rest, problem: '--set needs KEY=VALUE' };
      }
      settings.push('--set', value);
      index += 1;
    } else if (arg.startsWith('--set=')) {
      settings.push('--set', arg.slice('--set='.length));
    } else if (arg === '--env-only') {
      settings.push(arg);
    } else if (arg !== '--') {
      rest.push(arg);
    }
  }
  return { settings, rest, problem: null };
}
