/** What `git` says of a folder (plan 34, B-19). */
export interface GitStatus {
  /** `false` for a folder that is not inside a repository — not an error (S-109). */
  readonly repository: boolean;
  readonly clean: boolean;
  /** The paths with changes, as `git status --porcelain` names them. */
  readonly changed: readonly string[];
  /** The branch checked out; `null` outside a repository, or detached. */
  readonly branch: string | null;
  /** `user.name` and `user.email` of the folder; `null` when either is missing (D-22). */
  readonly identity: { readonly name: string; readonly email: string } | null;
}

/** How a revert ended: the inverse commit, or a conflict — the tree left as it was (S-107). */
export type RevertOutcome =
  { readonly kind: 'reverted'; readonly sha: string } | { readonly kind: 'conflict' };

/** A diff, cut at the port's ceiling. */
export interface GitDiff {
  readonly text: string;
  readonly truncated: boolean;
}

/**
 * What a run asks of `git` in the folder of its work (plan 34, B-19; proposal §9.8, §15.4). **There
 * is no `push`**: push, pull request and merge belong to the person (D-18) — and the architecture
 * lint keeps every other part of the core from calling `git` (S-110).
 *
 * Every folder is one the run already resolved through the allowlist; a worktree is made only under
 * an allowed root (S-111).
 */
export interface GitPort {
  status(folder: string): Promise<GitStatus>;
  branchExists(folder: string, name: string): Promise<boolean>;
  /** Creates [name] from where the folder is and checks it out. */
  createBranch(folder: string, name: string): Promise<void>;
  /** Checks out [name], which exists — a branch the preflight chose to reuse (S-123). */
  checkout(folder: string, name: string): Promise<void>;
  /**
   * Adds everything and commits it with [message].
   *
   * @returns the sha, or `null` when there was nothing to commit — never an empty commit (S-114)
   */
  commitAll(folder: string, message: string): Promise<string | null>;
  /** The commit of the branch whose message carries [trailer] — the one a restart already made (S-115). */
  findCommit(folder: string, trailer: string): Promise<string | null>;
  revert(folder: string, sha: string): Promise<RevertOutcome>;
  /** The diff of [from] alone, or of the range [from]..[to]. */
  diff(folder: string, from: string, to?: string): Promise<GitDiff>;
  /**
   * A worktree of [branch] at [path], made from [folder].
   *
   * @throws {WorkspaceNotAllowedError} [path] is not under a root the user may use — before `git` runs
   */
  addWorktree(folder: string, path: string, branch: string, userId: string): Promise<void>;
  removeWorktree(folder: string, path: string): Promise<void>;
}

export const GIT_PORT = Symbol('GitPort');
