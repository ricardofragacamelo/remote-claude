import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { ChildProcess, SpawnOptions } from 'node:child_process';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  commandEnvironment,
  HeadAndTail,
  SHELL,
  ShellCommandRunner,
} from '@adapter/outbound/process/shell-command.runner';
import { KILL_GRACE_MS } from '@adapter/outbound/process/node-child-process.runner';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

/** A child that the test drives: what it writes, when it closes. */
class FakeChild extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  pid: number | undefined = 4242;
  exitCode: number | null = null;
}

function setup(options: { pid?: number | undefined; killThrows?: boolean } = {}) {
  const child = new FakeChild();
  if ('pid' in options) {
    child.pid = options.pid;
  }
  const spawned: { command: string; args: readonly string[]; options: SpawnOptions }[] = [];
  const kills: [number, string][] = [];
  const log = new RecordingLogger();
  const runner = new ShellCommandRunner(
    { PATH: '/bin' },
    log.logger,
    (command, args, spawnOptions) => {
      spawned.push({ command, args, options: spawnOptions });
      return child as unknown as ChildProcess;
    },
    (pid, signal) => {
      kills.push([pid, signal]);
      if (options.killThrows === true) {
        throw new Error('ESRCH');
      }
    },
  );
  return { child, runner, spawned, kills, log };
}

const request = { command: 'npm test && echo ok', cwd: '/w', timeoutMs: 1_000, maxBytes: 64 };
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

afterEach(() => {
  vi.useRealTimers();
});

describe('the command of a verification — plan 34, B-10', () => {
  it('lets a command with no deadline run as long as it takes — plan 32, S-263', async () => {
    vi.useFakeTimers();
    const { child, runner, kills } = setup();
    const pending = runner.run({ ...request, timeoutMs: null });

    vi.advanceTimersByTime(7 * 86_400_000);
    expect(kills).toEqual([]);
    child.emit('close', 0);
    await expect(pending).resolves.toMatchObject({ exitCode: 0, timedOut: false });
  });

  it('runs the line as written in /bin/sh, in a group of its own, in the folder — S-42', async () => {
    const { child, runner, spawned } = setup();
    const pending = runner.run(request);
    child.stdout.write('a\n');
    child.stderr.write('b\n');
    child.emit('close', 3);
    const result = await pending;

    expect(spawned[0]).toMatchObject({
      command: SHELL,
      args: ['-c', 'exec 2>&1\nnpm test && echo ok'],
      options: { cwd: '/w', env: { PATH: '/bin' }, detached: true },
    });
    expect(result).toMatchObject({ exitCode: 3, size: 4, truncated: false, timedOut: false });
    expect(text(result.output)).toBe('a\nb\n');
  });

  it('a deadline sends SIGTERM to the group, then SIGKILL after the grace — S-44', async () => {
    vi.useFakeTimers();
    const { child, runner, kills } = setup();
    const pending = runner.run(request);
    vi.advanceTimersByTime(1_000);
    expect(kills).toEqual([[4242, 'SIGTERM']]);
    vi.advanceTimersByTime(KILL_GRACE_MS);
    expect(kills).toEqual([
      [4242, 'SIGTERM'],
      [4242, 'SIGKILL'],
    ]);
    child.emit('close', null);
    const result = await pending;

    expect(result).toMatchObject({ exitCode: null, timedOut: true, aborted: false });
  });

  it('an abort kills the group, and the command ends as aborted — S-45', async () => {
    const { child, runner, kills } = setup();
    const abort = new AbortController();
    const pending = runner.run({ ...request, signal: abort.signal });
    abort.abort();
    child.exitCode = 143;
    child.emit('close', 143);
    const result = await pending;

    expect(kills[0]).toEqual([4242, 'SIGTERM']);
    expect(result).toMatchObject({ exitCode: null, aborted: true });
  });

  it('signals nothing a child already gone, or never started', async () => {
    const gone = setup({ killThrows: true });
    const abort = new AbortController();
    const pending = gone.runner.run({ ...request, signal: abort.signal });
    abort.abort();
    gone.child.emit('close', 0);
    await pending;
    expect(
      gone.log.withOp('workflow.verify').some((line) => line.msg.includes('already gone')),
    ).toBe(true);

    const none = setup({ pid: undefined });
    const second = new AbortController();
    const waiting = none.runner.run({ ...request, signal: second.signal });
    second.abort();
    none.child.emit('error', new Error('ENOENT'));
    none.child.emit('close', null);
    expect((await waiting).exitCode).toBeNull();
    expect(none.kills).toEqual([]);

    const exited = setup();
    exited.child.exitCode = 0;
    const third = new AbortController();
    const done = exited.runner.run({ ...request, signal: third.signal });
    third.abort();
    exited.child.emit('close', 0);
    await done;
    expect(exited.kills).toEqual([]);
  });

  it('logs the command, the folder, the code and the size — never the output — S-48', async () => {
    const { child, runner, log } = setup();
    const pending = runner.run(request);
    child.stdout.write('SECRET=hunter2\n');
    child.emit('close', 0);
    await pending;

    expect(log.withOp('workflow.verify').at(-1)).toMatchObject({
      level: 'debug',
      command: 'npm test && echo ok',
      cwd: '/w',
      exitCode: 0,
      size: 15,
    });
    expect(JSON.stringify(log.lines)).not.toContain('hunter2');
  });

  it('gives the command the environment without the configuration of the installation', () => {
    expect(
      commandEnvironment({ PATH: '/bin', HOME: '/h', RC_DATABASE_URL: 'pg://x', GONE: undefined }),
    ).toEqual({ PATH: '/bin', HOME: '/h' });
  });
});

describe('what a command wrote, within a ceiling — plan 34, S-46', () => {
  it('keeps it all when it fits', () => {
    const kept = new HeadAndTail(8);
    kept.push(Buffer.from('abc'));
    kept.push(Buffer.from('def'));

    expect(kept.kept()).toEqual({ bytes: new Uint8Array(Buffer.from('abcdef')), truncated: false });
  });

  it('keeps the start and the end past it, with a mark between', () => {
    const kept = new HeadAndTail(4);
    for (const chunk of ['0123', '4567', '89', 'abcdefgh', 'XYZW']) {
      kept.push(Buffer.from(chunk));
    }
    const result = kept.kept();

    expect(kept.size).toBe(22);
    expect(result.truncated).toBe(true);
    expect(text(result.bytes).startsWith('0123')).toBe(true);
    expect(text(result.bytes).endsWith('XYZW')).toBe(true);
    expect(text(result.bytes)).toContain('14 bytes omitted');
  });
});
