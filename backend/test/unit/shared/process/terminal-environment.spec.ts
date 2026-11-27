import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { PROCESS_MARKER } from '@shared/process/process-marker';
import {
  TERMINAL_MARKER,
  TERMINAL_OWNER_VALUE,
  terminalEnvironment,
} from '@shared/process/terminal-environment';
import { processEnvironment } from '@infra/config/process-environment';

const FALLBACK = { accountHome: '/home/account', parentPid: 4242 };

/** Every name `.env.example` declares — the file `pnpm dev` loads into the backend's process. */
function declaredInEnvExample(): string[] {
  const file = fileURLToPath(new URL('../../../../../.env.example', import.meta.url));

  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .map((line) => /^\s*([A-Z][A-Z0-9_]*)\s*=/.exec(line)?.[1])
    .filter((name): name is string => name !== undefined);
}

describe('terminalEnvironment — plan 12, B-07', () => {
  it('takes out every key of the configuration schema — S-41', () => {
    // Held against the schema itself, like `hostEnvironment`'s own S-108: a configuration key
    // added tomorrow is tested here without anybody remembering to add it by name.
    const asInput = Object.fromEntries(
      Object.keys(processEnvironment()).map((name) => [name, 'leaked']),
    );

    const survivors = Object.keys(terminalEnvironment(asInput, FALLBACK)).filter(
      (name) => asInput[name] !== undefined,
    );

    expect(survivors).toEqual([]);
  });

  it('takes out a secret `.env.example` declares but the schema does not need — S-42', () => {
    const undeclared = {
      RC_POSTGRES_PASSWORD: 'secret',
      RC_KEYCLOAK_ADMIN_PASSWORD: 'secret',
    };

    const result = terminalEnvironment(undeclared, FALLBACK);

    expect(result['RC_POSTGRES_PASSWORD']).toBeUndefined();
    expect(result['RC_KEYCLOAK_ADMIN_PASSWORD']).toBeUndefined();
  });

  it('is a deny-by-default allow list: an unknown variable never passes, declared or not', () => {
    // The allow list is the point (D-10): unlike `hostEnvironment`, nothing new ever leaks in by
    // omission — the opposite failure mode from a deny list, proven directly.
    for (const name of declaredInEnvExample()) {
      if (['PATH', 'HOME', 'LANG', 'TZ'].includes(name)) continue;
      expect(terminalEnvironment({ [name]: 'x' }, FALLBACK)[name], name).toBeUndefined();
    }
  });

  it('keeps what a shell needs from the machine, and sets TERM/COLORTERM — S-43', () => {
    const machine = {
      PATH: '/usr/bin:/bin',
      HOME: '/home/me',
      USER: 'me',
      LOGNAME: 'me',
      SHELL: '/bin/zsh',
      LANG: 'pt_BR.UTF-8',
      LC_ALL: 'pt_BR.UTF-8',
      TZ: 'America/Sao_Paulo',
      TMPDIR: '/tmp',
      XDG_CONFIG_HOME: '/home/me/.config',
      SSH_AUTH_SOCK: '/tmp/ssh-agent.sock',
    };

    const result = terminalEnvironment(machine, FALLBACK);

    expect(result).toMatchObject({
      ...machine,
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
    });
  });

  it('falls back to C.UTF-8 and the account home when the base has neither — S-44', () => {
    const result = terminalEnvironment({ PATH: '/usr/bin' }, FALLBACK);

    expect(result['LANG']).toBe('C.UTF-8');
    expect(result['HOME']).toBe('/home/account');
  });

  it('does not fall back when the base already names LANG and HOME', () => {
    const result = terminalEnvironment({ LANG: 'en_US.UTF-8', HOME: '/home/me' }, FALLBACK);

    expect(result['LANG']).toBe('en_US.UTF-8');
    expect(result['HOME']).toBe('/home/me');
  });

  it("carries its own mark, never the agent subprocess's — S-45", () => {
    const result = terminalEnvironment({}, FALLBACK);

    expect(result[TERMINAL_MARKER.owner]).toBe(TERMINAL_OWNER_VALUE);
    expect(result[TERMINAL_MARKER.parentPid]).toBe('4242');
    expect(result[PROCESS_MARKER.owner]).toBeUndefined();
    expect(result[PROCESS_MARKER.parentPid]).toBeUndefined();
  });

  it('never touches the environment it was given', () => {
    const machine = { PATH: '/usr/bin' };

    terminalEnvironment(machine, FALLBACK);

    expect(machine).toEqual({ PATH: '/usr/bin' });
  });
});
