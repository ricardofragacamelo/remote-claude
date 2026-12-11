import { execFileText } from '../../shared/process/exec-file-text';

/** `git` run by the workflow outside its port — forbidden by `git-runs-by-its-port`. */
export const commit = (): string => execFileText('git');
