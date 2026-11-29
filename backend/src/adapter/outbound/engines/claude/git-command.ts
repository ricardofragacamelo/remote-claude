import { execFileText } from '@shared/process/exec-file-text';
import { hostEnvironment } from '@shared/process/host-environment';

/** Runs one `git` subprocess and answers its stdout, or rejects. Injectable, so a unit test runs no `git`. */
export type GitCommand = (
  args: readonly string[],
  options: {
    readonly cwd?: string;
    readonly timeoutMs: number;
    /** Added on top of the machine's environment — the transport policy of a fetch (plan 29, B-05). */
    readonly env?: Readonly<Record<string, string>>;
  },
) => Promise<string>;

/**
 * `git`, with the machine's environment minus the backend's own (plan 13, B-20) — over
 * {@link execFileText}, the same `execFile`-as-text convention
 * {@link import('./installation-facts.adapter').runPathCli} uses: never a shell string, so nothing
 * in a marketplace's URL or a plugin's name is ever interpreted by a shell.
 * `GIT_TERMINAL_PROMPT=0` is ours, added on top — never a credential, a refusal to let an
 * unreachable private repository hang the request waiting for a password nobody can type.
 */
export const runGit: GitCommand = (args, { cwd, timeoutMs, env }) =>
  execFileText('git', args, {
    ...(cwd === undefined ? {} : { cwd }),
    timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
    env: { ...hostEnvironment(process.env), ...env, GIT_TERMINAL_PROMPT: '0' },
  });
