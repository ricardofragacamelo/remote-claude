import { spawn } from 'node:child_process';
import type { ChildProcess, SpawnOptions } from 'node:child_process';

import type { CommandRequest, CommandResult, CommandRunner } from '@application/workflow';
import { truncationMark } from '@domain/workflow';
import type { Logger } from '@shared/logging/logger';
import { MAX_TIMER_MS } from '@shared/time/system-scheduler';
import { KILL_GRACE_MS } from './node-child-process.runner';

/** The shell every command of a verification runs in (D-10). */
export const SHELL = '/bin/sh';

/** What starting the shell needs — the seam a unit test replaces. */
export type ShellSpawn = (
  command: string,
  args: readonly string[],
  options: SpawnOptions,
) => ChildProcess;

/** What signalling the whole group of the shell needs — its children too, never one left behind. */
export type GroupKill = (pid: number, signal: NodeJS.Signals) => void;

/** The environment a command of the project gets: the backend's own, without its configuration. */
export function commandEnvironment(
  environment: Readonly<Record<string, string | undefined>>,
): Readonly<Record<string, string>> {
  const kept: Record<string, string> = {};
  for (const [name, value] of Object.entries(environment)) {
    // `RC_*` is how this installation is configured — its secrets among them — and no test needs it.
    if (value !== undefined && !name.startsWith('RC_')) {
      kept[name] = value;
    }
  }
  return kept;
}

/**
 * What a command wrote, kept within a ceiling as it arrives: the start, up to half of it, and the
 * last bytes in a window that slides — memory never grows with a test suite that talks a lot.
 */
export class HeadAndTail {
  private readonly head: Buffer[] = [];
  private headBytes = 0;
  private tail: Buffer[] = [];
  private tailBytes = 0;
  size = 0;

  constructor(private readonly half: number) {}

  push(chunk: Buffer): void {
    this.size += chunk.length;
    const room = this.half - this.headBytes;
    if (room > 0) {
      const first = chunk.subarray(0, room);
      this.head.push(first);
      this.headBytes += first.length;
      chunk = chunk.subarray(first.length);
    }
    if (chunk.length === 0) {
      return;
    }
    this.tail.push(chunk);
    this.tailBytes += chunk.length;
    while (this.tailBytes - (this.tail[0]?.length ?? 0) >= this.half) {
      this.tailBytes -= (this.tail.shift() as Buffer).length;
    }
  }

  /** The output kept, and whether its middle was left out. */
  kept(): { readonly bytes: Uint8Array; readonly truncated: boolean } {
    let tail = Buffer.concat(this.tail);
    if (tail.length > this.half) {
      tail = tail.subarray(tail.length - this.half);
    }
    const omitted = this.size - this.headBytes - tail.length;
    const parts =
      omitted > 0
        ? [...this.head, Buffer.from(truncationMark(omitted)), tail]
        : [...this.head, tail];
    return { bytes: new Uint8Array(Buffer.concat(parts)), truncated: omitted > 0 };
  }
}

/**
 * The commands of the verifications (plan 34, B-10): `/bin/sh -c` with the string as written (D-10),
 * stderr into stdout so the log reads in the order it was written, in a process group of its own —
 * a deadline or an abort sends `SIGTERM` to the whole group, then `SIGKILL` after the grace of
 * ADR-016, so `npm test` and every child it started go with the shell. Its line has the command,
 * the folder, the exit code and the size — never the output (S-48).
 */
export class ShellCommandRunner implements CommandRunner {
  constructor(
    private readonly environment: Readonly<Record<string, string>>,
    private readonly logger: Logger,
    private readonly spawnShell: ShellSpawn = spawn,
    private readonly killGroup: GroupKill = (pid, signal) => {
      process.kill(-pid, signal);
    },
  ) {}

  run(request: CommandRequest): Promise<CommandResult> {
    const started = Date.now();
    const output = new HeadAndTail(Math.max(1, Math.floor(request.maxBytes / 2)));
    let timedOut = false;
    let aborted = false;
    let grace: NodeJS.Timeout | null = null;

    // `exec 2>&1` first: the command itself stays exactly what the person wrote.
    const child = this.spawnShell(SHELL, ['-c', `exec 2>&1\n${request.command}`], {
      cwd: request.cwd,
      env: this.environment,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const terminate = (): void => {
      this.signal(child, 'SIGTERM');
      grace = setTimeout(() => {
        this.signal(child, 'SIGKILL');
      }, KILL_GRACE_MS);
    };
    const deadline =
      request.timeoutMs === null
        ? null
        : setTimeout(
            () => {
              timedOut = true;
              terminate();
            },
            Math.min(request.timeoutMs, MAX_TIMER_MS),
          );
    const onAbort = (): void => {
      aborted = true;
      terminate();
    };
    request.signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout?.on('data', (chunk: Buffer) => {
      output.push(chunk);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      output.push(chunk);
    });

    return new Promise<CommandResult>((resolve) => {
      let settled = false;
      const settle = (exitCode: number | null): void => {
        if (settled) {
          return;
        }
        settled = true;
        if (deadline !== null) {
          clearTimeout(deadline);
        }
        if (grace !== null) {
          clearTimeout(grace);
        }
        request.signal?.removeEventListener('abort', onAbort);
        const kept = output.kept();
        const result: CommandResult = {
          exitCode: timedOut || aborted ? null : exitCode,
          durationMs: Date.now() - started,
          output: kept.bytes,
          size: output.size,
          truncated: kept.truncated,
          timedOut,
          aborted,
        };
        this.said(request, result);
        resolve(result);
      };
      // A shell that cannot start (the folder is gone): no code, and the verification fails.
      child.once('error', () => {
        settle(null);
      });
      child.once('close', (code: number | null) => {
        settle(code);
      });
    });
  }

  /** [signal] to the whole group of [child], when it is still there. */
  private signal(child: ChildProcess, signal: NodeJS.Signals): void {
    if (child.pid === undefined || child.exitCode !== null) {
      return;
    }
    try {
      this.killGroup(child.pid, signal);
    } catch (error) {
      // The group is gone already — what the next line of the log would say anyway.
      this.logger.debug(
        { op: 'workflow.verify', layer: 'adapter', signal, err: error },
        'the group of a command was already gone',
      );
    }
  }

  private said(request: CommandRequest, result: CommandResult): void {
    this.logger.debug(
      {
        op: 'workflow.verify',
        layer: 'adapter',
        command: request.command,
        cwd: request.cwd,
        exitCode: result.exitCode,
        durationMs: result.durationMs,
        size: result.size,
        truncated: result.truncated,
        timedOut: result.timedOut,
        aborted: result.aborted,
      },
      'a command of a verification ended',
    );
  }
}
