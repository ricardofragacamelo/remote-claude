import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  commandEnvironment,
  ShellCommandRunner,
} from '@adapter/outbound/process/shell-command.runner';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

/** A real `/bin/sh`, in a folder of its own (plan 34, B-10). */
describe('the command of a verification, run for real', () => {
  let folder: string;
  let runner: ShellCommandRunner;
  const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

  beforeAll(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'rc-verify-'));
    const logger = new RecordingLogger().logger;
    runner = new ShellCommandRunner(commandEnvironment(process.env), logger);
  });

  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  const run = (
    command: string,
    extra: Partial<{ timeoutMs: number; maxBytes: number; signal: AbortSignal }> = {},
  ) => runner.run({ command, cwd: folder, timeoutMs: 10_000, maxBytes: 4_096, ...extra });

  it('runs the line as written in its folder, stderr with stdout, with its exit code — S-42', async () => {
    const result = await run('pwd && echo out && echo err >&2 && exit 3');

    expect(result.exitCode).toBe(3);
    expect(text(result.output)).toBe(`${folder}\nout\nerr\n`);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('kills a command past its deadline, and says it timed out — S-44', async () => {
    const started = Date.now();
    const result = await run('sleep 30', { timeoutMs: 300 });

    expect(result).toMatchObject({ exitCode: null, timedOut: true });
    expect(Date.now() - started).toBeLessThan(10_000);
  });

  it('kills a command when it is aborted — S-45', async () => {
    const abort = new AbortController();
    const pending = run('sleep 30', { signal: abort.signal });
    setTimeout(() => abort.abort(), 200);
    const result = await pending;

    expect(result).toMatchObject({ exitCode: null, aborted: true });
  });

  it('keeps the start and the end of an output past the ceiling — S-46', async () => {
    const result = await run('seq 1 5000', { maxBytes: 1_000 });
    const kept = text(result.output);

    expect(result.truncated).toBe(true);
    expect(result.exitCode).toBe(0);
    expect(kept.startsWith('1\n2\n')).toBe(true);
    expect(kept.endsWith('4999\n5000\n')).toBe(true);
    expect(result.size).toBeGreaterThan(20_000);
  });

  it('kills the children of the shell with it — none outlives the deadline', async () => {
    const result = await run('sleep 30 & sleep 30; wait', { timeoutMs: 300 });

    expect(result.timedOut).toBe(true);
  });

  it('a folder that is gone gives no exit code', async () => {
    const result = await runner.run({
      command: 'true',
      cwd: path.join(folder, 'gone'),
      timeoutMs: 5_000,
      maxBytes: 64,
    });

    expect(result.exitCode).toBeNull();
  });

  it('a command that does not exist ends with 127 — S-47', async () => {
    const result = await run('surely-not-a-command-34');

    expect(result.exitCode).toBe(127);
  });
});
