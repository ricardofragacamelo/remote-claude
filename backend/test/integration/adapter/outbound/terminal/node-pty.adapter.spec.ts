import { execSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { NodePtyAdapter } from '@adapter/outbound/terminal/node-pty.adapter';
import { ptyPortFactory } from '@infra/modules/terminal.module';
import { FakeTerminalAllowlist } from '../../../../support/fakes/fake-terminal-allowlist';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const FLOW = { coalesceWindowMs: 10, maxFrameBytes: 65_536 };

/** Whether a pid is still a live process — reading `/proc` rather than signalling it. */
function isAlive(pid: number): boolean {
  return existsSync(`/proc/${String(pid)}`);
}

/** The pid of a live child of `parentPid`, by parentage — never by name or argv. */
function childOf(parentPid: number): number | null {
  try {
    const pid = execSync(`ps --ppid ${String(parentPid)} -o pid=`, { encoding: 'utf8' }).trim();
    return pid === '' ? null : Number.parseInt(pid, 10);
  } catch {
    // `ps` exits non-zero when the parent has no children (yet) — not a test failure.
    return null;
  }
}

/**
 * Waits until `check()` is true, or fails after `timeoutMs` — a poll, never a fixed sleep.
 *
 * Ten seconds by default: a real shell that starts and answers `stty size` takes milliseconds alone
 * and seconds when the whole coverage run shares the machine (plan 14, F0 cycle 1). The deadline
 * only matters when something is wrong, so a wide one costs nothing.
 */
async function waitFor(check: () => boolean, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error('timed out waiting for the condition');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** Waits for `parentPid` to have a child, and answers its pid. */
async function waitForChildOf(parentPid: number, timeoutMs = 3_000): Promise<number> {
  const found: { pid: number | null } = { pid: null };
  await waitFor(() => {
    found.pid = childOf(parentPid);
    return found.pid !== null;
  }, timeoutMs);

  if (found.pid === null) {
    throw new Error('unreachable: waitFor only returns once found.pid is set');
  }
  return found.pid;
}

describe('NodePtyAdapter, against a real shell — plan 12, B-08', () => {
  it('spawns, delivers output, and reports a clean exit', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    let output = '';
    let exit: { code: number | null; signal: string | null } | null = null;

    const handle = adapter.start({
      shell: '/bin/sh',
      args: ['-c', 'echo hi-from-pty; exit 0'],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });

    handle.onData((data) => {
      output += data;
    });
    handle.onExit((value) => {
      exit = value;
    });

    await waitFor(() => exit !== null);

    expect(output).toContain('hi-from-pty');
    expect(exit).toEqual({ code: 0, signal: null });
    expect(log.withOp('terminal.pty.spawn')).toHaveLength(1);
    expect(log.withOp('terminal.pty.exit')).toHaveLength(1);
  });

  it('writes input through to the shell', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    let output = '';
    const handle = adapter.start({
      shell: '/bin/sh',
      args: [],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });
    handle.onData((data) => {
      output += data;
    });

    handle.write('echo written-by-test\n');
    await waitFor(() => output.includes('written-by-test'));

    handle.close(1_000);
  });

  it('resizes the pty, which a shell reports back through `stty size`', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    let output = '';
    const handle = adapter.start({
      shell: '/bin/bash',
      args: [],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });
    handle.onData((data) => {
      output += data;
    });

    handle.resize(100, 40);
    handle.write('stty size\n');
    await waitFor(() => /\b40 100\b/.test(output));

    handle.close(1_000);
  });

  it('closes with SIGHUP, and escalates to SIGKILL for a process that ignores it', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    let exit: { code: number | null; signal: string | null } | null = null;
    let ready = false;
    const handle = adapter.start({
      // A shell's `trap '' HUP` does not reliably protect it here: the kernel can deliver SIGHUP
      // to a session leader independently of a POSIX trap. Node's own signal handler does not —
      // this is the process actually being watched for exit, not a child a shell forked. It
      // prints once the handler is registered, so the test never races the child's own startup.
      shell: process.execPath,
      args: [
        '-e',
        "process.on('SIGHUP', () => {}); console.log('ready'); setTimeout(() => {}, 30_000);",
      ],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });
    handle.onData((data) => {
      if (data.includes('ready')) ready = true;
    });
    handle.onExit((value) => {
      exit = value;
    });

    await waitFor(() => ready);
    handle.close(200);

    await waitFor(() => exit !== null, 5_000);
    expect(exit).toEqual({ code: null, signal: 'SIGKILL' });
  });

  it('stops delivering to a listener once it unsubscribes', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    const handle = adapter.start({
      shell: '/bin/sh',
      args: [],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });

    let dataCalls = 0;
    const unsubscribeData = handle.onData(() => {
      dataCalls += 1;
    });
    let titleCalls = 0;
    const unsubscribeTitle = handle.onTitleChanged(() => {
      titleCalls += 1;
    });
    let exitCalls = 0;
    const unsubscribeExit = handle.onExit(() => {
      exitCalls += 1;
    });

    unsubscribeData();
    unsubscribeTitle();
    unsubscribeExit();

    handle.write('echo after-unsubscribe\n');
    await new Promise((resolve) => setTimeout(resolve, 200));
    handle.close(1_000);
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(dataCalls).toBe(0);
    expect(titleCalls).toBe(0);
    expect(exitCalls).toBe(0);
  });

  it('reports a non-zero exit code as processExited material, not a signal — S-58', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    let exit: { code: number | null; signal: string | null } | null = null;
    const handle = adapter.start({
      shell: '/bin/sh',
      args: ['-c', 'exit 3'],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });
    handle.onExit((value) => {
      exit = value;
    });

    await waitFor(() => exit !== null);
    expect(exit).toEqual({ code: 3, signal: null });
  });

  it('closing the shell kills a foreground child — S-59', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    let ready = false;
    const handle = adapter.start({
      shell: '/bin/sh',
      args: [],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });
    handle.onData((data) => {
      if (data.includes('ready')) ready = true;
    });

    await waitFor(() => {
      handle.write('echo ready\n');
      return ready;
    });
    // Foreground, not backgrounded: a background job gets its own process group, out of the
    // terminal's foreground one — a *foreground* child is the one the kernel's own hangup
    // delivers to automatically when the session leader (the shell) goes, same as any terminal.
    handle.write('sleep 30\n');
    const childPid = await waitForChildOf(handle.pid);
    expect(isAlive(childPid)).toBe(true);

    handle.close(1_000);

    await waitFor(() => !isAlive(childPid), 5_000);
  });

  it('a job the user detached (`setsid`) survives closing the terminal — S-61, ADR-017', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    const pidFile = join(mkdtempSync(join(tmpdir(), 'rc-pty-detached-')), 'child.pid');
    let ready = false;
    const handle = adapter.start({
      shell: '/bin/sh',
      args: [],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });
    handle.onData((data) => {
      if (data.includes('ready')) ready = true;
    });

    await waitFor(() => {
      handle.write('echo ready\n');
      return ready;
    });
    // `setsid` moves it to its own session — out of the pty's process group entirely, exactly
    // what a user running `nohup … & disown` or `setsid …` gets today in any other terminal.
    handle.write(
      `setsid sh -c 'echo $$ > ${pidFile}; exec sleep 30' < /dev/null > /dev/null 2>&1 &\n`,
    );
    await waitFor(() => existsSync(pidFile) && readFileSync(pidFile, 'utf8').trim() !== '');
    const detachedPid = Number.parseInt(readFileSync(pidFile, 'utf8'), 10);
    expect(isAlive(detachedPid)).toBe(true);

    handle.close(1_000);
    await new Promise((resolve) => setTimeout(resolve, 500));

    try {
      expect(isAlive(detachedPid)).toBe(true);
    } finally {
      try {
        process.kill(detachedPid, 'SIGKILL');
      } catch {
        // Already gone is fine — this is cleanup, not the assertion.
      }
    }
  });

  it('never throws closing a pty that has already exited', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    let exited = false;
    const handle = adapter.start({
      shell: '/bin/sh',
      args: ['-c', 'exit 0'],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });
    handle.onExit(() => {
      exited = true;
    });

    await waitFor(() => exited);

    expect(() => {
      handle.close(1_000);
    }).not.toThrow();
  });

  it('pauses and resumes delivery, for backpressure (B-10 calls into this)', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    let output = '';
    const handle = adapter.start({
      shell: '/bin/sh',
      args: ['-c', 'yes flowing'],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });
    handle.onData((data) => {
      output += data;
    });

    await waitFor(() => output.includes('flowing'));
    handle.pause();
    const sizeWhenPaused = output.length;
    await new Promise((resolve) => setTimeout(resolve, 150));
    const grewWhilePaused = output.length - sizeWhenPaused;

    handle.resume();
    await waitFor(() => output.length > sizeWhenPaused + grewWhilePaused + 1_000, 3_000);

    handle.close(1_000);

    // A little can land in flight right as pause() is called — the point is that it does not keep
    // growing at the same rate, not that it freezes at the exact instant.
    expect(grewWhilePaused).toBeLessThan(5_000);
  });

  it('fires onTitleChanged when the foreground program changes', async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    const titles: string[] = [];
    const handle = adapter.start({
      shell: '/bin/sh',
      args: [],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });
    handle.onTitleChanged((title) => titles.push(title));

    // Gives the shell a moment to finish its own startup before writing to it.
    await new Promise((resolve) => setTimeout(resolve, 300));

    // A foreground command (not backgrounded) becomes the process the pty reports.
    handle.write('sleep 3\n');
    await waitFor(() => titles.some((title) => title.includes('sleep')));

    handle.close(1_000);
  });

  it("never hands the shell the backend's own secrets — S-47, by the adapter itself", async () => {
    const log = new RecordingLogger();
    const adapter = await NodePtyAdapter.create(FLOW, log.logger);

    // The adapter reads the real `process.env` itself (no caller-supplied environment to trust),
    // so this test plants the secrets there — exactly where a real backend's would be — rather
    // than handing them to `spawn()` as an argument nothing in the real code path would accept.
    const planted = {
      DATABASE_URL: 'postgresql://user:secret@localhost/db',
      RC_POSTGRES_PASSWORD: 'secret',
      OIDC_ISSUER: 'http://localhost:8080/realms/remote-claude',
    };
    for (const [name, value] of Object.entries(planted)) {
      process.env[name] = value;
    }

    let output = '';
    try {
      const handle = adapter.start({
        shell: '/bin/sh',
        args: [],
        cwd: process.cwd(),
        cols: 80,
        rows: 24,
        shellIntegration: false,
      });
      handle.onData((data) => {
        output += data;
      });

      handle.write('env\n');
      await waitFor(() => output.includes('PATH='));

      handle.close(1_000);
    } finally {
      for (const name of Object.keys(planted)) {
        delete process.env[name];
      }
    }

    expect(output).not.toContain('DATABASE_URL');
    expect(output).not.toContain('secret');
    expect(output).not.toContain('OIDC_');
  });
});

describe('ptyPortFactory, enabled for somebody — plan 12, B-08, D-04', () => {
  it('loads the real node-pty adapter — S-62, the boot-refusal half proved by the lack of a catch', async () => {
    const allowlist = new FakeTerminalAllowlist();
    const log = new RecordingLogger();

    const port = await ptyPortFactory(log.logger, allowlist);

    expect(port).toBeInstanceOf(NodePtyAdapter);
  });
});

describe('NodePtyAdapter, decoding UTF-8 — plan 12, B-08', () => {
  async function outputOf(script: string, marker: string): Promise<string> {
    const adapter = await NodePtyAdapter.create(FLOW, new RecordingLogger().logger);
    let output = '';
    const handle = adapter.start({
      shell: '/bin/sh',
      args: ['-c', script],
      cwd: process.cwd(),
      cols: 80,
      rows: 24,
      shellIntegration: false,
    });
    handle.onData((data) => {
      output += data;
    });
    await waitFor(() => output.includes(marker), 5_000);
    handle.close(500);
    return output;
  }

  it('a character split across two reads of the PTY arrives whole — S-53', async () => {
    // The two bytes of "é", a fifth of a second apart: two reads, far past the coalescing window.
    const output = await outputOf(
      String.raw`printf '\303'; sleep 0.2; printf '\251-end\n'`,
      '-end',
    );

    expect(output).toContain('é-end');
    expect(output).not.toContain('\uFFFD');
  });

  it('bytes that are not UTF-8 become U+FFFD, and the stream goes on — S-54', async () => {
    const output = await outputOf(String.raw`printf '\377\376'; printf 'ok-after\n'`, 'ok-after');

    expect(output).toContain('\uFFFD');
    expect(output).toContain('ok-after');
  });
});

describe('NodePtyAdapter, refusing what is not a shell — plan 12, B-08, S-52', () => {
  it.each([
    ['a path that does not exist', '/nonexistent/rc-shell'],
    ['a directory', '/tmp'],
    ['a file that is not executable', '/etc/hostname'],
  ])('throws for %s, instead of a terminal that dies at once', async (_label, shell) => {
    const adapter = await NodePtyAdapter.create(FLOW, new RecordingLogger().logger);

    expect(() =>
      adapter.start({
        shell,
        args: [],
        cwd: process.cwd(),
        cols: 80,
        rows: 24,
        shellIntegration: false,
      }),
    ).toThrow();
  });
});
