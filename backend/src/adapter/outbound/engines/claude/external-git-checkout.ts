import { promises as fs } from 'node:fs';
import path from 'node:path';

import type { MarketplaceEntrySource } from '@domain/engines/claude';
import type { GitCommand } from './git-command';

/** How long fetching another repository gets — somebody else's, possibly larger than a catalogue (D-07). */
export const EXTERNAL_FETCH_TIMEOUT_MS = 60_000;

const FULL_COMMIT_LENGTH = 40;

/** A `git` entry, as the domain reads it. */
export type ExternalGitSource = Extract<MarketplaceEntrySource, { type: 'git' }>;

/** What {@link checkoutExternal} leaves on disk: the checkout, and the commit it holds. */
export interface ExternalCheckout {
  readonly directory: string;
  readonly commit: string;
}

/**
 * Why a step failed, for the debug log — only what is ours to say: the exit code, and whether the
 * time ran out. Never the error's message, which `execFile` writes with the whole command line, the
 * catalogue's address in it (B-06).
 */
export interface CheckoutFailure {
  readonly exitCode: number | string | null;
  readonly timedOut: boolean;
}

/** Where a failure goes — the caller's debug log. */
export type CheckoutFailureLog = (step: string, failure: CheckoutFailure) => void;

function failureOf(error: unknown): CheckoutFailure {
  const raw = (typeof error === 'object' && error !== null ? error : {}) as Record<string, unknown>;
  const code = raw['code'];
  return {
    exitCode: typeof code === 'number' || typeof code === 'string' ? code : null,
    timedOut: raw['killed'] === true,
  };
}

/**
 * Fetches another repository a marketplace entry names, at the commit the catalogue fixed it at
 * (plan 29, B-04, B-05; D-02, D-06): `git init` in a fresh directory under [baseDir], one shallow
 * `fetch` of the `sha` — or the `ref`, or `HEAD` — and a detached `checkout` of what came. With a
 * `sha`, the checkout must be that commit, or nothing is answered.
 *
 * The `git` of every step runs with `GIT_ALLOW_PROTOCOL` set to [schemes], so no transport outside
 * the configuration opens — not `ext::`, not a submodule over another one —, and the address goes
 * after `--`, where `git` never reads an option. Whatever fails, the directory is removed and `null`
 * is answered: the caller says "the source did not answer", and nothing is left behind (S-23).
 */
export async function checkoutExternal(
  git: GitCommand,
  options: {
    readonly baseDir: string;
    readonly schemes: readonly string[];
    readonly logFailure: CheckoutFailureLog;
  },
  source: ExternalGitSource,
): Promise<ExternalCheckout | null> {
  await fs.mkdir(options.baseDir, { recursive: true });
  const directory = await fs.mkdtemp(path.join(options.baseDir, '.external-'));
  const run = (args: readonly string[]): Promise<string> =>
    git(args, {
      cwd: directory,
      timeoutMs: EXTERNAL_FETCH_TIMEOUT_MS,
      env: { GIT_ALLOW_PROTOCOL: options.schemes.join(':') },
    });

  try {
    await run(['init', '--quiet']);
    await run([
      'fetch',
      '--quiet',
      '--depth',
      '1',
      '--no-tags',
      '--',
      source.repository,
      source.sha ?? source.ref ?? 'HEAD',
    ]);
    await run(['checkout', '--quiet', '--detach', 'FETCH_HEAD']);
    const commit = (await run(['rev-parse', 'HEAD'])).trim();

    if (commit.length !== FULL_COMMIT_LENGTH || (source.sha !== null && commit !== source.sha)) {
      options.logFailure('pin', { exitCode: null, timedOut: false });
      await removeCheckout(directory, options.logFailure);
      return null;
    }
    return { directory, commit };
  } catch (error) {
    options.logFailure('fetch', failureOf(error));
    await removeCheckout(directory, options.logFailure);
    return null;
  }
}

/** Removes a checkout; a failure to remove is logged, and is not the caller's failure. */
export async function removeCheckout(directory: string, log: CheckoutFailureLog): Promise<void> {
  await fs.rm(directory, { recursive: true, force: true }).catch((error: unknown) => {
    log('cleanup', failureOf(error));
  });
}
