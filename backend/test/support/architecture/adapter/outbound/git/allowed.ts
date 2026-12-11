import { execFileText } from '../../../shared/process/exec-file-text';

/** `git` run by the adapter of the `GitPort` — allowed by `git-runs-by-its-port`. */
export const commit = (): string => execFileText('git');
