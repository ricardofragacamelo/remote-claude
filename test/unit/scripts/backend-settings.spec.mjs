import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  NEVER_ON_COMMAND_LINE,
  backendCommand,
  catalogueVariables,
  computedSettings,
  splitBackendOptions,
} from '../../../scripts/lib/backend-settings.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/** The secrets of the backend's catalogue, as `catalog-lines.ts` lists them. */
function backendSecrets() {
  const source = fs.readFileSync(
    path.join(repoRoot, 'backend/src/infrastructure/config/installation-settings/catalog-lines.ts'),
    'utf8',
  );
  const list = /const SECRET[^=]*= new Set\(\[([^\]]*)\]\)/.exec(source)?.[1] ?? '';
  return [...list.matchAll(/'([A-Z0-9_]+)'/g)].map((match) => match[1]).sort();
}

describe('what a script hands the backend on its command line — ADR-033', () => {
  const declared = new Set(['RC_WEB_PORT', 'LOG_LEVEL', 'DATABASE_URL', 'OIDC_ISSUER']);

  it('passes what the run computed, sorted, never what it only read — S-134', () => {
    const settings = computedSettings(
      { RC_WEB_PORT: '5173', LOG_LEVEL: 'debug', OIDC_ISSUER: 'http://a' },
      { RC_WEB_PORT: '5999', LOG_LEVEL: 'debug', OIDC_ISSUER: 'http://b', UNDECLARED: '1' },
      declared,
    );

    expect(settings).toEqual(['--set', 'OIDC_ISSUER=http://b', '--set', 'RC_WEB_PORT=5999']);
  });

  it('never puts a secret on the command line, where `ps` shows it', () => {
    expect(computedSettings({}, { DATABASE_URL: 'postgres://u:p@h/db' }, declared)).toEqual([]);
  });

  it('passes a value the run blanked, which is a value — S-127', () => {
    expect(computedSettings({ LOG_LEVEL: 'debug' }, { LOG_LEVEL: '' }, declared)).toEqual([
      '--set',
      'LOG_LEVEL=',
    ]);
  });

  it('leaves out a variable the run removed', () => {
    expect(computedSettings({ LOG_LEVEL: 'debug' }, {}, declared)).toEqual([]);
  });

  it('keeps the list of secrets equal to the backend catalogue', () => {
    expect([...NEVER_ON_COMMAND_LINE].sort()).toEqual(backendSecrets());
  });

  it('reads every variable `.env.example` declares', () => {
    const variables = catalogueVariables(repoRoot);

    expect(variables.has('RC_WORKFLOW_MAX_COST_USD')).toBe(true);
    expect(variables.has('DATABASE_URL')).toBe(true);
  });
});

describe('the arguments of the backend script', () => {
  it('puts the settings after a `--`, so pnpm hands them on', () => {
    expect(backendCommand(['--filter', './backend', 'dev'], ['--set', 'A=1'])).toEqual([
      '--filter',
      './backend',
      'dev',
      '--',
      '--set',
      'A=1',
    ]);
  });

  it('adds nothing when there is nothing to hand on', () => {
    expect(backendCommand(['dev'], [])).toEqual(['dev']);
  });
});

describe('the backend options of `pnpm dev -- …` — S-134', () => {
  it('takes `--set`, `--set=` and `--env-only` out, in order, and leaves the rest', () => {
    expect(
      splitBackendOptions([
        '--',
        '--set',
        'A=1',
        '--public',
        '--set=B=2',
        '--env-only',
        '--url',
        'x',
      ]),
    ).toEqual({
      settings: ['--set', 'A=1', '--set', 'B=2', '--env-only'],
      rest: ['--public', '--url', 'x'],
      problem: null,
    });
  });

  it('says what is wrong with a `--set` with nothing after it', () => {
    expect(splitBackendOptions(['--set']).problem).toBe('--set needs KEY=VALUE');
  });
});
