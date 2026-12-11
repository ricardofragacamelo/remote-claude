import { appendFile, mkdir, readFile } from 'node:fs/promises';
import nodePath from 'node:path';

import { Inject, Injectable } from '@nestjs/common';

import type { GitDiff, GitPort, GitStatus, RevertOutcome } from '@application/workflow';
import { WORKSPACE_ALLOWLIST_SOURCE } from '@application/workspace';
import type { WorkspaceAllowlistSource } from '@application/workspace';
import { UserId } from '@domain/auth';
import { execFileText } from '@shared/process/exec-file-text';
import { hostEnvironment } from '@shared/process/host-environment';
import { LOGGER, type Logger } from '@shared/logging/logger';

/** How long one `git` call may take: a commit of a large batch included. */
const GIT_TIMEOUT_MS = 60_000;

/** What a diff keeps — the start of it; the rest is cut and said so. */
const DIFF_MAX_BYTES = 1024 * 1024;

/** A branch name or a revision a run hands `git`: never an option, never a path out of the refs. */
const REF = /^(?!-)[A-Za-z0-9._/-]{1,200}$/;
const SHA = /^[0-9a-f]{7,40}$/;
/** A revision of a range: a branch or a sha, and a walk back from it (`main~1`). */
const REVISION = /^(?!-)[A-Za-z0-9._/~^-]{1,200}$/;

/** One `git` call, with the exit code — `git` answers many questions with it. */
interface GitAnswer {
  readonly code: number;
  readonly stdout: string;
}

/** The exit code an `execFile` rejection carries, or `null` when `git` never ran. */
function exitOf(error: unknown): number | null {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'number' ? code : null;
}

/** The text of [file] — empty when there is none yet; any other failure goes up. */
async function textOf(file: string): Promise<string> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if ((error as { code?: unknown }).code === 'ENOENT') {
      return '';
    }
    throw error;
  }
}

function checked(value: string, pattern: RegExp, what: string): string {
  if (!pattern.test(value)) {
    throw new Error(`not a ${what}: ${JSON.stringify(value)}`);
  }
  return value;
}

/**
 * The `GitPort` over `git` itself (plan 34, B-19): `execFile` with the arguments as a list — never a
 * shell —, the machine's environment without the backend's own, no terminal prompt. No `push`.
 */
@Injectable()
export class ProcessGit implements GitPort {
  constructor(
    @Inject(WORKSPACE_ALLOWLIST_SOURCE) private readonly allowlist: WorkspaceAllowlistSource,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async status(folder: string): Promise<GitStatus> {
    const inside = await this.ask(folder, ['rev-parse', '--is-inside-work-tree']);
    if (inside.code !== 0 || inside.stdout.trim() !== 'true') {
      return { repository: false, clean: true, changed: [], branch: null, identity: null };
    }
    const porcelain = await this.must(folder, ['status', '--porcelain']);
    const changed = porcelain
      .split('\n')
      .filter((line) => line.length > 3)
      .map((line) => line.slice(3));
    const branch = await this.ask(folder, ['symbolic-ref', '--short', '-q', 'HEAD']);
    const name = (await this.ask(folder, ['config', 'user.name'])).stdout.trim();
    const email = (await this.ask(folder, ['config', 'user.email'])).stdout.trim();
    return {
      repository: true,
      clean: changed.length === 0,
      changed,
      branch: branch.code === 0 ? branch.stdout.trim() : null,
      identity: name === '' || email === '' ? null : { name, email },
    };
  }

  async branchExists(folder: string, name: string): Promise<boolean> {
    const ref = `refs/heads/${checked(name, REF, 'branch')}`;
    return (await this.ask(folder, ['show-ref', '--verify', '--quiet', ref])).code === 0;
  }

  async createBranch(folder: string, name: string): Promise<void> {
    await this.must(folder, ['checkout', '-q', '-b', checked(name, REF, 'branch')]);
  }

  async checkout(folder: string, name: string): Promise<void> {
    await this.must(folder, ['checkout', '-q', checked(name, REF, 'branch')]);
  }

  async commitAll(folder: string, message: string): Promise<string | null> {
    await this.must(folder, ['add', '-A']);
    if ((await this.ask(folder, ['diff', '--cached', '--quiet'])).code === 0) {
      return null;
    }
    await this.must(folder, ['commit', '-q', '-m', message]);
    return (await this.must(folder, ['rev-parse', 'HEAD'])).trim();
  }

  async findCommit(folder: string, trailer: string): Promise<string | null> {
    const found = await this.ask(folder, [
      'log',
      '-n',
      '1',
      '--format=%H',
      '--fixed-strings',
      `--grep=${trailer}`,
    ]);
    const sha = found.stdout.trim();
    return found.code === 0 && sha !== '' ? sha : null;
  }

  async revert(folder: string, sha: string): Promise<RevertOutcome> {
    const reverted = await this.ask(folder, ['revert', '--no-edit', checked(sha, SHA, 'sha')]);
    if (reverted.code !== 0) {
      // A conflict: the revert is taken back, and the tree is as it was (S-107).
      await this.ask(folder, ['revert', '--abort']);
      return { kind: 'conflict' };
    }
    return { kind: 'reverted', sha: (await this.must(folder, ['rev-parse', 'HEAD'])).trim() };
  }

  async diff(folder: string, from: string, to?: string): Promise<GitDiff> {
    const args =
      to === undefined
        ? ['show', '--format=', checked(from, SHA, 'sha')]
        : ['diff', checked(from, REVISION, 'revision'), checked(to, REVISION, 'revision')];
    const text = await this.must(folder, args, DIFF_MAX_BYTES * 4);
    const bytes = Buffer.from(text);
    return bytes.byteLength <= DIFF_MAX_BYTES
      ? { text, truncated: false }
      : { text: bytes.subarray(0, DIFF_MAX_BYTES).toString(), truncated: true };
  }

  async addWorktree(folder: string, path: string, branch: string, userId: string): Promise<void> {
    // Only under a root the user may use — refused before `git` runs (S-111).
    this.allowlist.current().resolve(path, UserId.create(userId));
    const name = checked(branch, REF, 'branch');
    const args = (await this.branchExists(folder, name))
      ? ['worktree', 'add', '--', path, name]
      : ['worktree', 'add', '-b', name, '--', path];
    await this.excluded(folder, path);
    await this.must(folder, args);
  }

  /**
   * A worktree inside [folder] kept out of its `git status` (plan 34, D-89): the first folder of the
   * way to it written once in the repository's own `info/exclude` — local, never committed.
   */
  private async excluded(folder: string, path: string): Promise<void> {
    const inside = nodePath.relative(folder, path);
    if (inside === '' || inside.startsWith('..') || nodePath.isAbsolute(inside)) {
      return;
    }
    const line = `/${inside.split(nodePath.sep)[0] as string}/`;
    const file = nodePath.resolve(
      folder,
      (await this.must(folder, ['rev-parse', '--git-path', 'info/exclude'])).trim(),
    );
    const fields = { op: 'workflow.git', layer: 'adapter', verb: 'exclude', file, line };
    this.logger.debug(fields, 'keeping the worktrees out of the status');
    const known = await textOf(file);
    if (known.split('\n').includes(line)) {
      this.logger.debug({ ...fields, written: false }, 'the worktrees were already kept out');
      return;
    }
    const separator = known === '' || known.endsWith('\n') ? '' : '\n';
    await mkdir(nodePath.dirname(file), { recursive: true });
    await appendFile(file, `${separator}${line}\n`);
    this.logger.debug({ ...fields, written: true }, 'the worktrees are kept out');
  }

  async removeWorktree(folder: string, path: string): Promise<void> {
    await this.must(folder, ['worktree', 'remove', '--force', '--', path]);
  }

  /** The output of a call that must succeed. */
  private async must(folder: string, args: readonly string[], maxBuffer?: number): Promise<string> {
    const answer = await this.ask(folder, args, maxBuffer);
    if (answer.code !== 0) {
      throw new Error(`git ${String(args[0])} exited with ${String(answer.code)}`);
    }
    return answer.stdout;
  }

  /** One call, logged in `debug` with its verb and its end — never its output (S-110). */
  private async ask(
    folder: string,
    args: readonly string[],
    maxBuffer = DIFF_MAX_BYTES,
  ): Promise<GitAnswer> {
    const started = Date.now();
    let answer: GitAnswer;
    try {
      const stdout = await execFileText('git', args, {
        cwd: folder,
        timeoutMs: GIT_TIMEOUT_MS,
        maxBuffer,
        env: { ...hostEnvironment(process.env), GIT_TERMINAL_PROMPT: '0' },
      });
      answer = { code: 0, stdout };
    } catch (error) {
      const code = exitOf(error);
      if (code === null) {
        this.logger.warn(
          { op: 'workflow.git', layer: 'adapter', verb: args[0], folder, err: error },
          'git did not run',
        );
        throw error;
      }
      answer = { code, stdout: '' };
    }
    this.logger.debug(
      {
        op: 'workflow.git',
        layer: 'adapter',
        verb: args[0],
        folder,
        exitCode: answer.code,
        durationMs: Date.now() - started,
      },
      'git answered',
    );
    return answer;
  }
}
