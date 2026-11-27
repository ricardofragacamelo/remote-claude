import { chmodSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { NodeShellCatalog } from '@adapter/outbound/terminal/node-shell-catalog';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

/** A scratch directory with an `/etc/shells` of the test's own and a few programs. */
function machine(shellsFile: string | null) {
  const directory = mkdtempSync(path.join(tmpdir(), 'rc-shells-'));
  const program = (name: string) => {
    const file = path.join(directory, name);
    writeFileSync(file, '#!/bin/sh\n');
    chmodSync(file, 0o755);
    return file;
  };
  const file = path.join(directory, 'shells');
  if (shellsFile !== null) {
    writeFileSync(file, shellsFile);
  }
  return { directory, program, file };
}

describe('NodeShellCatalog — plan 12, B-14, D-13', () => {
  it('offers the account shell, then each executable of /etc/shells once — S-111', async () => {
    const box = machine(null);
    const account = box.program('bash');
    const dash = box.program('dash');
    symlinkSync(dash, path.join(box.directory, 'sh'));
    const other = path.join(mkdtempSync(path.join(tmpdir(), 'rc-shells-other-')), 'dash');
    writeFileSync(other, '#!/bin/sh\n');
    chmodSync(other, 0o755);
    writeFileSync(
      box.file,
      [
        '# comment',
        '',
        account,
        dash,
        path.join(box.directory, 'sh'),
        path.join(box.directory, 'missing'),
        'relative/zsh',
        other,
      ].join('\n'),
    );

    const catalog = new NodeShellCatalog(new RecordingLogger().logger, {
      shellsFile: box.file,
      accountShell: () => account,
    });

    expect(await catalog.builtIn()).toEqual([
      { name: 'bash', path: account, args: ['-l'], source: 'account' },
      { name: 'dash', path: dash, args: ['-l'], source: 'detected' },
      { name: other, path: other, args: ['-l'], source: 'detected' },
    ]);
  });

  it.each([
    ['absent', null],
    ['empty', ''],
  ])('offers only the account shell when /etc/shells is %s — S-115', async (_label, contents) => {
    const box = machine(contents);
    const account = box.program('zsh');

    const catalog = new NodeShellCatalog(new RecordingLogger().logger, {
      shellsFile: box.file,
      accountShell: () => account,
    });

    expect(await catalog.builtIn()).toEqual([
      { name: 'zsh', path: account, args: ['-l'], source: 'account' },
    ]);
  });

  it('falls back to /bin/sh when the account names no shell', async () => {
    const box = machine('');
    const catalog = new NodeShellCatalog(new RecordingLogger().logger, {
      shellsFile: box.file,
      accountShell: () => undefined,
    });

    expect((await catalog.builtIn())[0]).toMatchObject({ name: 'sh', path: '/bin/sh' });
  });

  it('tells an executable from a missing path, a plain file and a directory', async () => {
    const box = machine('');
    const plain = path.join(box.directory, 'plain');
    writeFileSync(plain, 'x');
    chmodSync(plain, 0o644);
    const catalog = new NodeShellCatalog(new RecordingLogger().logger);

    expect(await catalog.stateOf(box.program('ok'))).toBe('executable');
    expect(await catalog.stateOf(path.join(box.directory, 'gone'))).toBe('missing');
    expect(await catalog.stateOf(plain)).toBe('notExecutable');
    expect(await catalog.stateOf(box.directory)).toBe('notExecutable');
  });

  it('reads the real machine by default', async () => {
    const profiles = await new NodeShellCatalog(new RecordingLogger().logger).builtIn();

    expect(profiles[0]?.source).toBe('account');
  });
});
