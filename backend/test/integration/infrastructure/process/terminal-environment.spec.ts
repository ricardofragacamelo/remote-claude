import { execFile } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { describe, expect, it } from 'vitest';

import { terminalEnvironment } from '@shared/process/terminal-environment';

const run = promisify(execFile);

describe('terminalEnvironment, in a real shell — plan 12, B-07', () => {
  it("does not show DATABASE_URL, OIDC_* or RC_* in a real shell's own `env` — S-47", async () => {
    const backendLookingEnvironment = {
      PATH: process.env['PATH'],
      HOME: process.env['HOME'],
      DATABASE_URL: 'postgresql://user:secret@localhost/db',
      RC_POSTGRES_PASSWORD: 'secret',
      RC_WORKSPACE_ALLOWLIST_FILE: '/etc/remote-claude/workspaces.yaml',
      OIDC_ISSUER: 'http://localhost:8080/realms/remote-claude',
      OIDC_CLIENT_ID_WEB: 'remote-claude-web',
    };

    const env = terminalEnvironment(backendLookingEnvironment, {
      accountHome: process.env['HOME'] ?? '/root',
      parentPid: process.pid,
    });

    const { stdout } = await run('/bin/sh', ['-c', 'env'], { env });

    expect(stdout).not.toContain('DATABASE_URL');
    expect(stdout).not.toContain('OIDC_');
    expect(stdout).not.toContain('RC_POSTGRES_PASSWORD');
    expect(stdout).not.toContain('RC_WORKSPACE_ALLOWLIST_FILE');
    expect(stdout).not.toContain('secret');
  });

  it("a login shell rereads the user's own profile — S-48", async () => {
    const fixtureHome = mkdtempSync(join(tmpdir(), 'rc-terminal-profile-'));
    writeFileSync(join(fixtureHome, '.profile'), 'export TERMINAL_FIXTURE_MARKER=from-profile\n');

    const env = terminalEnvironment(
      { PATH: process.env['PATH'] },
      { accountHome: fixtureHome, parentPid: process.pid },
    );

    // `bash -l` (login) reads `~/.profile` when neither `.bash_profile` nor `.bash_login` exists —
    // exactly the shell of login this backend opens the terminal as (B-07).
    const { stdout } = await run('/usr/bin/bash', ['-l', '-c', 'echo "$TERMINAL_FIXTURE_MARKER"'], {
      env,
    });

    expect(stdout.trim()).toBe('from-profile');
  });
});
