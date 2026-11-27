import { describe, expect, it } from 'vitest';

import { TerminalSpawnFailedError } from '@domain/terminal';
import { ptyPortFactory } from '@infra/modules/terminal.module';
import { FakeTerminalAllowlist } from '../../../support/fakes/fake-terminal-allowlist';
import { RecordingLogger } from '../../../support/fakes/recording-logger';

describe('ptyPortFactory — plan 12, B-08, D-04', () => {
  it('never requires node-pty when the terminal is off for everyone — S-63', async () => {
    const allowlist = new FakeTerminalAllowlist();
    allowlist.denyEveryone();
    const recording = new RecordingLogger();

    const port = await ptyPortFactory(recording.logger, allowlist);

    expect(() =>
      port.start({
        shell: '/bin/zsh',
        args: [],
        cwd: '/srv',
        cols: 80,
        rows: 24,
        shellIntegration: false,
      }),
    ).toThrow(TerminalSpawnFailedError);
    expect(recording.withOp('terminal.pty.load')).toEqual([
      expect.objectContaining({ level: 'info' }),
    ]);
  });

  it('refuses to boot when the terminal is on for somebody and node-pty cannot load — S-62', async () => {
    const allowlist = new FakeTerminalAllowlist();

    await expect(
      ptyPortFactory(new RecordingLogger().logger, allowlist, () =>
        Promise.reject(new Error('Cannot find module node-pty')),
      ),
    ).rejects.toThrow('Cannot find module node-pty');
  });
});
