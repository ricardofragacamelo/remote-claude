import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  SHELL_INTEGRATION_DIR,
  shellIntegrationFor,
} from '@adapter/outbound/terminal/shell-integration';

const DIR = '/opt/rc/shell-integration';

describe('shellIntegrationFor — plan 12, B-15, D-12', () => {
  it('starts bash from our init file, telling it the profile asked for a login shell — S-117', () => {
    expect(shellIntegrationFor('/usr/bin/bash', ['-l'], true, DIR, {})).toEqual({
      args: ['--init-file', `${DIR}/bash/rc.bash`, '-i'],
      env: { REMOTE_CLAUDE_SHELL_LOGIN: '1' },
      injected: 'bash',
    });
  });

  it('starts a non-login bash from our init file without the login flag', () => {
    expect(shellIntegrationFor('/bin/bash', [], true, DIR, {})).toEqual({
      args: ['--init-file', `${DIR}/bash/rc.bash`, '-i'],
      env: {},
      injected: 'bash',
    });
  });

  it('leaves a bash profile with arguments of its own exactly as the user wrote it', () => {
    expect(shellIntegrationFor('/bin/bash', ['--norc'], true, DIR, {})).toEqual({
      args: ['--norc'],
      env: {},
      injected: null,
    });
  });

  it('points zsh at our startup files, arguments untouched — S-117', () => {
    expect(shellIntegrationFor('/usr/bin/zsh', ['-l'], true, DIR, {})).toEqual({
      args: ['-l'],
      env: { ZDOTDIR: `${DIR}/zsh` },
      injected: 'zsh',
    });
  });

  it('puts our directory first in XDG_DATA_DIRS for fish, keeping the machine one — S-117', () => {
    expect(
      shellIntegrationFor('/usr/bin/fish', ['-l'], true, DIR, { XDG_DATA_DIRS: '/custom/share' }),
    ).toEqual({
      args: ['-l'],
      env: { XDG_DATA_DIRS: `${DIR}/fish-data:/custom/share` },
      injected: 'fish',
    });
    expect(shellIntegrationFor('fish', [], true, DIR, {}).env).toEqual({
      XDG_DATA_DIRS: `${DIR}/fish-data:/usr/local/share:/usr/share`,
    });
  });

  it('reads a login argv[0] as the shell it names', () => {
    expect(shellIntegrationFor('-zsh', [], true, DIR, {}).injected).toBe('zsh');
  });

  it.each(['/bin/sh', '/usr/bin/dash', '/bin/rbash', '/usr/bin/tcsh'])(
    'opens %s without integration and without error — S-119',
    (shell) => {
      expect(shellIntegrationFor(shell, ['-l'], true, DIR, {})).toEqual({
        args: ['-l'],
        env: {},
        injected: null,
      });
    },
  );

  it('injects nothing when the user turned the integration off — S-118', () => {
    expect(shellIntegrationFor('/bin/bash', ['-l'], false, DIR, {})).toEqual({
      args: ['-l'],
      env: {},
      injected: null,
    });
  });

  it('ships every script the plan names beside the adapter', () => {
    for (const file of [
      'bash/rc.bash',
      'zsh/.zshenv',
      'zsh/.zprofile',
      'zsh/.zshrc',
      'zsh/.zlogin',
      'fish-data/fish/vendor_conf.d/remote-claude.fish',
    ]) {
      expect(existsSync(`${SHELL_INTEGRATION_DIR}/${file}`)).toBe(true);
    }
  });
});
