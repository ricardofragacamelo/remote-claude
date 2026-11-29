import { mkdtempSync, rmSync } from 'node:fs';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  checkoutExternal,
  EXTERNAL_FETCH_TIMEOUT_MS,
} from '@adapter/outbound/engines/claude/external-git-checkout';
import type {
  CheckoutFailure,
  ExternalGitSource,
} from '@adapter/outbound/engines/claude/external-git-checkout';
import type { GitCommand } from '@adapter/outbound/engines/claude/git-marketplace-plugin-source';

const REPOSITORY = 'https://user-not-ours.example.com/private/ext.git';
const SHA = '0123456789abcdef0123456789abcdef01234567';
const OTHER = 'f'.repeat(40);

interface GitCall {
  readonly args: readonly string[];
  readonly cwd: string | undefined;
  readonly timeoutMs: number;
  readonly env: Readonly<Record<string, string>> | undefined;
}

/**
 * A `GitCommand` that runs nothing: it records every call, answers [head] to `rev-parse`, and
 * rejects the step named [failAt] with [failure].
 */
function recordingGit(options: { head?: string; failAt?: string; failure?: unknown }): {
  readonly git: GitCommand;
  readonly calls: GitCall[];
} {
  const calls: GitCall[] = [];
  const git: GitCommand = (args, { cwd, timeoutMs, env }) => {
    calls.push({ args, cwd, timeoutMs, env });
    if (args[0] === options.failAt) {
      return Promise.reject(options.failure);
    }
    return Promise.resolve(args[0] === 'rev-parse' ? `${options.head ?? SHA}\n` : '');
  };
  return { git, calls };
}

function sourceWith(pin: { sha?: string | null; ref?: string | null }): ExternalGitSource {
  return {
    type: 'git',
    repository: REPOSITORY,
    path: null,
    sha: pin.sha ?? null,
    ref: pin.ref ?? null,
  };
}

describe('checkoutExternal — plan 29, B-04, B-05, B-06', () => {
  let baseDir: string;
  let logged: { step: string; failure: CheckoutFailure }[];

  beforeEach(() => {
    baseDir = mkdtempSync(path.join(tmpdir(), 'rc-external-base-'));
    logged = [];
  });

  afterEach(() => {
    rmSync(baseDir, { recursive: true, force: true });
  });

  function run(git: GitCommand, source: ExternalGitSource, schemes = ['https', 'file']) {
    return checkoutExternal(
      git,
      { baseDir, schemes, logFailure: (step, failure) => logged.push({ step, failure }) },
      source,
    );
  }

  it('inits, fetches the sha after --, checks it out detached, and answers the checkout — S-29, S-31', async () => {
    const { git, calls } = recordingGit({});

    const checkout = await run(git, sourceWith({ sha: SHA, ref: 'main' }));

    expect(checkout?.commit).toBe(SHA);
    expect(path.dirname(checkout?.directory ?? '')).toBe(baseDir);
    expect(path.basename(checkout?.directory ?? '')).toMatch(/^\.external-/);
    expect(calls.map((call) => call.args)).toEqual([
      ['init', '--quiet'],
      ['fetch', '--quiet', '--depth', '1', '--no-tags', '--', REPOSITORY, SHA],
      ['checkout', '--quiet', '--detach', 'FETCH_HEAD'],
      ['rev-parse', 'HEAD'],
    ]);
    for (const call of calls) {
      expect(call).toMatchObject({
        cwd: checkout?.directory,
        timeoutMs: EXTERNAL_FETCH_TIMEOUT_MS,
        env: { GIT_ALLOW_PROTOCOL: 'https:file' },
      });
    }
    expect(logged).toEqual([]);
  });

  it('fetches the ref when the catalogue publishes no sha', async () => {
    const { git, calls } = recordingGit({ head: OTHER });

    const checkout = await run(git, sourceWith({ ref: 'release/v1' }));

    expect(checkout?.commit).toBe(OTHER);
    expect(calls[1]?.args.at(-1)).toBe('release/v1');
  });

  it('fetches HEAD when the catalogue fixes nothing', async () => {
    const { git, calls } = recordingGit({ head: OTHER });

    const checkout = await run(git, sourceWith({}));

    expect(checkout?.commit).toBe(OTHER);
    expect(calls[1]?.args.at(-1)).toBe('HEAD');
  });

  it('answers nothing, and leaves nothing, when the checkout is not the sha — S-23', async () => {
    const { git } = recordingGit({ head: OTHER });

    expect(await run(git, sourceWith({ sha: SHA }))).toBeNull();

    expect(logged).toEqual([{ step: 'pin', failure: { exitCode: null, timedOut: false } }]);
    expect(await fs.readdir(baseDir)).toEqual([]);
  });

  it('answers nothing when what was checked out is not a full commit', async () => {
    const { git } = recordingGit({ head: 'not-a-commit' });

    expect(await run(git, sourceWith({}))).toBeNull();
    expect(await fs.readdir(baseDir)).toEqual([]);
  });

  it('says the time ran out, and leaves nothing, when the fetch is killed — S-22', async () => {
    const failure = Object.assign(new Error(`Command failed: git fetch -- ${REPOSITORY}`), {
      killed: true,
      code: null,
    });
    const { git } = recordingGit({ failAt: 'fetch', failure });

    expect(await run(git, sourceWith({ sha: SHA }))).toBeNull();

    expect(logged).toEqual([{ step: 'fetch', failure: { exitCode: null, timedOut: true } }]);
    expect(await fs.readdir(baseDir)).toEqual([]);
  });

  it.each([
    ['an exit code', { code: 128 }, 128],
    ['a system error code', { code: 'ENOENT' }, 'ENOENT'],
    ['a code of no known shape', { code: { nested: true } }, null],
    ['no object at all', 'boom', null],
  ])('logs %s of a failed step, and leaves nothing — S-23', async (_label, failure, exitCode) => {
    const { git } = recordingGit({ failAt: 'checkout', failure });

    expect(await run(git, sourceWith({ sha: SHA }))).toBeNull();

    expect(logged).toEqual([{ step: 'fetch', failure: { exitCode, timedOut: false } }]);
    expect(await fs.readdir(baseDir)).toEqual([]);
  });

  it('never logs the address, even when git’s error carries it — S-33', async () => {
    const failure = Object.assign(new Error(`fatal: unable to access '${REPOSITORY}'`), {
      code: 128,
      cmd: `git fetch -- ${REPOSITORY}`,
    });
    const { git } = recordingGit({ failAt: 'fetch', failure });

    await run(git, sourceWith({ sha: SHA }));

    expect(JSON.stringify(logged)).not.toContain('example.com');
  });

  it('creates the base directory when it does not exist yet', async () => {
    const nested = path.join(baseDir, 'not-yet');
    const { git } = recordingGit({});

    const checkout = await checkoutExternal(
      git,
      { baseDir: nested, schemes: ['https'], logFailure: () => undefined },
      sourceWith({ sha: SHA }),
    );

    expect(path.dirname(checkout?.directory ?? '')).toBe(nested);
  });
});
