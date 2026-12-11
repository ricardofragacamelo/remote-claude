import type { GitDiff, GitPort, GitStatus, RevertOutcome } from '@application/workflow';

/** One commit of the fake: its sha, its message, the branch it went on. */
export interface FakeCommit {
  readonly sha: string;
  readonly message: string;
  readonly branch: string;
}

/**
 * Git over memory (plan 34, F4): one folder's status, its branches and commits — what a test sets and
 * what the run did. `changes` is what the next commit takes; empty, nothing to commit.
 */
export class FakeGit implements GitPort {
  repository = true;
  identity: GitStatus['identity'] = { name: 'Pessoa', email: 'pessoa@example.test' };
  /** The files with changes now — what `status` lists and the next commit takes. */
  changes: string[] = ['src/a.ts'];
  /** Whether every batch leaves changes behind it, as a session that wrote files would. */
  dirtyAfterCommit = true;
  branch = 'main';
  readonly branches = new Set<string>(['main']);
  readonly commits: FakeCommit[] = [];
  readonly reverted: string[] = [];
  readonly worktrees: { folder: string; path: string; branch: string }[] = [];
  /** A revert that conflicts. */
  conflicts = false;
  /** What the next call throws, once. */
  failWith: Error | null = null;

  status(): Promise<GitStatus> {
    return this.answer({
      repository: this.repository,
      clean: this.changes.length === 0,
      changed: [...this.changes],
      branch: this.repository ? this.branch : null,
      identity: this.repository ? this.identity : null,
    });
  }

  branchExists(_folder: string, name: string): Promise<boolean> {
    return this.answer(this.branches.has(name));
  }

  createBranch(_folder: string, name: string): Promise<void> {
    this.branches.add(name);
    this.branch = name;
    return this.answer(undefined);
  }

  checkout(_folder: string, name: string): Promise<void> {
    this.branch = name;
    return this.answer(undefined);
  }

  commitAll(_folder: string, message: string): Promise<string | null> {
    if (this.changes.length === 0) {
      return this.answer(null);
    }
    const sha = `c${String(this.commits.length + 1).padStart(7, '0')}`;
    this.commits.push({ sha, message, branch: this.branch });
    this.changes = this.dirtyAfterCommit ? ['src/a.ts'] : [];
    return this.answer(sha);
  }

  findCommit(_folder: string, trailer: string): Promise<string | null> {
    return this.answer(
      this.commits.find((commit) => commit.message.includes(trailer))?.sha ?? null,
    );
  }

  revert(_folder: string, sha: string): Promise<RevertOutcome> {
    if (this.conflicts) {
      return this.answer({ kind: 'conflict' } as const);
    }
    this.reverted.push(sha);
    return this.answer({ kind: 'reverted', sha: `r-${sha}` } as const);
  }

  diff(_folder: string, from: string): Promise<GitDiff> {
    return this.answer({ text: `diff of ${from}`, truncated: false });
  }

  addWorktree(folder: string, path: string, branch: string): Promise<void> {
    this.worktrees.push({ folder, path, branch });
    this.branches.add(branch);
    return this.answer(undefined);
  }

  removeWorktree(): Promise<void> {
    return this.answer(undefined);
  }

  private answer<T>(value: T): Promise<T> {
    const failure = this.failWith;
    if (failure !== null) {
      this.failWith = null;
      return Promise.reject(failure);
    }
    return Promise.resolve(value);
  }
}
