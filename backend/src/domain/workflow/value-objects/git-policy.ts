/**
 * What a run does with git (plan 34, B-20; proposal §9.8): its own branch, a commit per batch that
 * passed its verification, a worktree when asked — and **never a push** (D-18). A workflow that does
 * not write `git` does nothing with it, and holds no folder.
 */
export interface GitPolicy {
  /** The template of the branch's name; `null`, `workflow/<name>-<short id>`. */
  readonly branch: string | null;
  readonly commit: 'perItem' | 'atEnd' | 'never';
  /** The run works in a worktree of its own, the person's folder untouched (S-118). */
  readonly worktree: boolean;
}

const COMMITS: readonly GitPolicy['commit'][] = ['perItem', 'atEnd', 'never'];

/** The policy of the workflow's `git`, or `null` when it writes none. */
export function gitPolicyOf(raw: unknown): GitPolicy | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Readonly<Record<string, unknown>>;
  const commit = COMMITS.find((value) => value === record['commit']) ?? 'perItem';
  return {
    branch: typeof record['branch'] === 'string' ? record['branch'] : null,
    commit,
    worktree: record['worktree'] === true,
  };
}

/** The name of a run's branch when the workflow names none: `workflow/<name>-<short id>`. */
export function defaultBranchOf(workflowName: string, runId: string): string {
  const name = workflowName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const short = runId.replace(/[^a-zA-Z0-9]/g, '').slice(-8);
  return `workflow/${name === '' ? 'run' : name}-${short}`;
}

/** The trailer every commit of a run carries — and what finds it again after a restart (S-115). */
export function commitTrailers(runId: string, key: string): string {
  return `Workflow-Run: ${runId}\nWorkflow-Item: ${key}`;
}
