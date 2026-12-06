import { accessSync, constants, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { NodePtyAdapter } from '@adapter/outbound/terminal/node-pty.adapter';
import type { PtyHandle } from '@application/terminal';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const FLOW = { coalesceWindowMs: 10, maxFrameBytes: 65_536 };
const OSC = '\u001b]633;';

/**
 * Where `name` is on this machine's `PATH`, or `null` — zsh and fish are test prerequisites, not
 * product ones: `pnpm doctor` names them, and their tests are skipped, with a warning, without them.
 */
function onPath(name: string): string | null {
  for (const directory of (process.env['PATH'] ?? '').split(delimiter)) {
    const candidate = join(directory, name);
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // Not in this directory — the next one may have it.
    }
  }
  return null;
}

/** The shell's path, or `null` with a warning saying what is skipped and how to run it. */
function testShell(name: 'zsh' | 'fish'): string | null {
  const path = onPath(name);
  if (path === null) {
    process.emitWarning(
      `${name} is not installed: its shell-integration tests (plan 12, S-117) are skipped. Install it (apt install ${name} · brew install ${name}) to run them — see pnpm doctor.`,
      { code: 'RC_TEST_SHELL_MISSING' },
    );
  }
  return path;
}

const ZSH = testShell('zsh');
const FISH = testShell('fish');

/** How many times `needle` occurs in `text`. */
function count(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

/** A shell of the real machine, with a home of the test's own and its output kept whole. */
class Shell {
  output = '';
  exited = false;

  private constructor(
    readonly handle: PtyHandle,
    readonly home: string,
  ) {
    handle.onData((data) => {
      this.output += data;
    });
    handle.onExit(() => {
      this.exited = true;
    });
  }

  static async start(options: {
    shell: string;
    args: string[];
    integration: boolean;
    profile?: string;
    /** Startup files of the user's own, by their path under the home — `.zshrc`, `config.fish`. */
    files?: Readonly<Record<string, string>>;
    log?: RecordingLogger;
  }): Promise<Shell> {
    const home = mkdtempSync(join(tmpdir(), 'rc-si-home-'));
    const files = {
      ...(options.profile === undefined ? {} : { '.profile': options.profile }),
      ...options.files,
    };
    for (const [relative, contents] of Object.entries(files)) {
      mkdirSync(dirname(join(home, relative)), { recursive: true });
      writeFileSync(join(home, relative), contents);
    }
    const adapter = await NodePtyAdapter.create(
      FLOW,
      (options.log ?? new RecordingLogger()).logger,
    );
    const previous = process.env['HOME'];
    process.env['HOME'] = home;
    try {
      return new Shell(
        adapter.start({
          shell: options.shell,
          args: options.args,
          cwd: home,
          cols: 120,
          rows: 30,
          shellIntegration: options.integration,
        }),
        home,
      );
    } finally {
      process.env['HOME'] = previous;
    }
  }

  /**
   * Types `line` and waits until `marker` shows up in what the shell wrote. The ceiling is generous:
   * the wait ends the moment the marker shows, and a real shell under the whole integration suite
   * took longer than five seconds to answer once (plan 14, progress, cycle 14).
   */
  async run(line: string, marker: string, timeoutMs = 15_000): Promise<void> {
    this.handle.write(line);
    const deadline = Date.now() + timeoutMs;
    while (!this.output.includes(marker)) {
      if (Date.now() > deadline) {
        throw new Error(`no ${JSON.stringify(marker)} in ${JSON.stringify(this.output)}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  close(): void {
    this.handle.close(500);
  }
}

/**
 * Shell integration against real shells — bash, zsh, fish and dash — plan 12, B-15, D-12.
 */
describe('shell integration, on a real shell — plan 12, B-15', () => {
  const shells: Shell[] = [];

  afterEach(() => {
    shells.splice(0).forEach((shell) => shell.close());
  });

  async function start(options: Parameters<typeof Shell.start>[0]): Promise<Shell> {
    const shell = await Shell.start(options);
    shells.push(shell);
    return shell;
  }

  it("marks bash's prompts and commands, and still reads the user's own profile — S-117", async () => {
    const shell = await start({
      shell: '/bin/bash',
      args: ['-l'],
      integration: true,
      profile: 'export TERMINAL_FIXTURE_MARKER=from-profile\n',
    });

    await shell.run('echo "fx=$TERMINAL_FIXTURE_MARKER"\n', 'fx=from-profile');
    await shell.run('false\n', `${OSC}D;1\u0007`);
    await shell.run('echo "login=${REMOTE_CLAUDE_SHELL_LOGIN-unset}"\n', 'login=unset');

    expect(shell.output).toContain(`${OSC}A\u0007`);
    expect(shell.output).toContain(`${OSC}B\u0007`);
    expect(shell.output).toContain(`${OSC}E;echo "fx=$TERMINAL_FIXTURE_MARKER"\u0007${OSC}C\u0007`);
    expect(shell.output).toContain(`${OSC}D;0\u0007`);
    const cwd = shell.output.split(`${OSC}P;Cwd=`)[1]?.split('\u0007')[0];
    expect(cwd).toMatch(/^\/.*rc-si-home-/);
  });

  it('escapes what a mark carries — a ; in a command line is never a field separator', async () => {
    const shell = await start({ shell: '/bin/bash', args: ['-l'], integration: true });

    await shell.run('echo a; echo b-$((1+1))\n', 'b-2');

    expect(shell.output).toContain(`${OSC}E;echo a\\x3b echo b-$((1+1))\u0007`);
  });

  it('starts bash without injection when the user turned integration off — S-118', async () => {
    const shell = await start({
      shell: '/bin/bash',
      args: ['-l'],
      integration: false,
      profile: 'export TERMINAL_FIXTURE_MARKER=plain\n',
    });

    await shell.run('echo "fx=$TERMINAL_FIXTURE_MARKER"\n', 'fx=plain');

    expect(shell.output).not.toContain(OSC);
  });

  it('opens a shell without support, without integration and without error — S-119', async () => {
    const shell = await start({ shell: '/bin/dash', args: ['-l'], integration: true });

    await shell.run('echo dash-$((2+2))\n', 'dash-4');

    expect(shell.output).not.toContain(OSC);
    expect(shell.exited).toBe(false);
  });

  it('opens even when the user profile fails halfway — S-121', async () => {
    const shell = await start({
      shell: '/bin/bash',
      args: ['-l'],
      integration: true,
      profile: 'false\nno-such-command-rc-fixture\nexport TERMINAL_FIXTURE_MARKER=after-failure\n',
    });

    await shell.run('echo "fx=$TERMINAL_FIXTURE_MARKER"\n', 'fx=after-failure');

    expect(shell.exited).toBe(false);
    expect(shell.output).toContain(`${OSC}A\u0007`);
  });

  it('a bash opened inside the terminal adds no marks of its own — S-122', async () => {
    const shell = await start({ shell: '/bin/bash', args: ['-l'], integration: true });
    await shell.run('', `${OSC}A\u0007`);

    await shell.run('/bin/bash\n', `${OSC}C\u0007`);
    await shell.run('echo inner-$((2+3))\n', 'inner-5');
    await shell.run('exit\n', `${OSC}D;0\u0007`);
    await shell.run('echo outer-done\n', 'outer-done');
    await shell.run('', `${OSC}D;0\u0007${OSC}P`);

    // Two commands of the outer shell — `bash` and the last `echo` — and nothing from the inner one.
    expect(count(shell.output, `${OSC}C\u0007`)).toBe(2);
    expect(count(shell.output, `${OSC}E;`)).toBe(2);
  });

  it('the backend passes the marks on and never logs them — S-120', async () => {
    const log = new RecordingLogger();
    const shell = await start({ shell: '/bin/bash', args: ['-l'], integration: true, log });

    await shell.run('echo s120\n', `${OSC}D;0\u0007`);

    expect(shell.output).toContain(`${OSC}E;echo s120\u0007`);
    expect(JSON.stringify(log.lines)).not.toContain('633;');
    expect(log.withOp('terminal.pty.spawn')).toEqual([
      expect.objectContaining({ shellIntegration: 'bash' }),
    ]);
  });

  describe.runIf(ZSH !== null)('zsh — S-117', () => {
    const zsh = ZSH as string;

    it("marks zsh's prompts and commands, and still reads the user's own startup files", async () => {
      const shell = await start({
        shell: zsh,
        args: ['-l'],
        integration: true,
        files: {
          '.zshenv': 'export ZENV_MARK=from-zshenv\n',
          '.zprofile': 'export ZPROF_MARK=from-zprofile\n',
          '.zshrc': 'export ZRC_MARK=from-zshrc\n',
        },
      });

      await shell.run(
        'echo "z=$ZENV_MARK,$ZPROF_MARK,$ZRC_MARK"\n',
        'z=from-zshenv,from-zprofile,from-zshrc',
      );
      await shell.run('false\n', `${OSC}D;1\u0007`);
      await shell.run('true\n', `${OSC}D;0\u0007`);

      expect(shell.output).toContain(`${OSC}A\u0007`);
      expect(shell.output).toContain(`${OSC}B\u0007`);
      expect(shell.output).toContain(`${OSC}E;false\u0007${OSC}C\u0007`);
      const cwd = shell.output.split(`${OSC}P;Cwd=`)[1]?.split('\u0007')[0];
      expect(cwd).toMatch(/^\/.*rc-si-home-/);
    });

    it('gives ZDOTDIR back to the user, and leaves none of its own variables behind', async () => {
      const shell = await start({ shell: zsh, args: ['-l'], integration: true });
      await shell.run('', `${OSC}A\u0007`);

      await shell.run(
        'echo "zd=$ZDOTDIR|${__rc_si_zdotdir-gone}|${__rc_si_user_zdotdir-gone}"\n',
        '|gone|gone',
      );

      expect(shell.output).toContain(`zd=${shell.home}|gone|gone`);
    });

    it('a zsh opened inside adds no marks of its own', async () => {
      const shell = await start({ shell: zsh, args: ['-l'], integration: true });
      await shell.run('', `${OSC}A\u0007`);

      await shell.run('zsh -f\n', `${OSC}C\u0007`);
      await shell.run('echo inner-$((2+3))\n', 'inner-5');
      await shell.run('exit\n', `${OSC}D;0\u0007`);
      await shell.run('echo outer-done\n', 'outer-done');
      await shell.run('', `${OSC}D;0\u0007${OSC}P`);

      expect(count(shell.output, `${OSC}C\u0007`)).toBe(2);
    });

    it("opens even when the user's .zshrc fails halfway", async () => {
      const shell = await start({
        shell: zsh,
        args: ['-l'],
        integration: true,
        files: { '.zshrc': 'false\nno-such-command-rc-fixture\nexport ZRC_MARK=after-failure\n' },
      });

      await shell.run('echo "z=$ZRC_MARK"\n', 'z=after-failure');

      expect(shell.exited).toBe(false);
      expect(shell.output).toContain(`${OSC}A\u0007`);
    });

    it('starts without injection when the user turned integration off — S-118', async () => {
      const shell = await start({
        shell: zsh,
        args: ['-l'],
        integration: false,
        files: { '.zshrc': 'export ZRC_MARK=plain\n' },
      });

      await shell.run('echo "z=$ZRC_MARK"\n', 'z=plain');

      expect(shell.output).not.toContain(OSC);
    });
  });

  describe.runIf(FISH !== null)('fish — S-117', () => {
    const fish = FISH as string;

    it("marks fish's prompts and commands, and still reads the user's own config.fish", async () => {
      const shell = await start({
        shell: fish,
        args: ['-l'],
        integration: true,
        files: { '.config/fish/config.fish': 'set -gx FISH_MARK from-config\n' },
      });

      await shell.run('echo "f=$FISH_MARK"\n', 'f=from-config');
      await shell.run('false\n', `${OSC}D;1\u0007`);
      await shell.run('true\n', `${OSC}D;0\u0007`);

      expect(shell.output).toContain(`${OSC}A\u0007`);
      expect(shell.output).toContain(`${OSC}E;false\u0007${OSC}C\u0007`);
      const cwd = shell.output.split(`${OSC}P;Cwd=`)[1]?.split('\u0007')[0];
      expect(cwd).toMatch(/^\/.*rc-si-home-/);
    });

    it("opens even when the user's config.fish fails halfway", async () => {
      const shell = await start({
        shell: fish,
        args: ['-l'],
        integration: true,
        files: {
          '.config/fish/config.fish':
            'false\nno-such-command-rc-fixture\nset -gx FISH_MARK after-failure\n',
        },
      });

      await shell.run('echo "f=$FISH_MARK"\n', 'f=after-failure');

      expect(shell.exited).toBe(false);
      expect(shell.output).toContain(`${OSC}A\u0007`);
    });

    it('starts without injection when the user turned integration off — S-118', async () => {
      const shell = await start({ shell: fish, args: ['-l'], integration: false });

      await shell.run('echo fish-$status-plain\n', 'fish-0-plain');

      expect(shell.output).not.toContain(OSC);
    });
  });
});
