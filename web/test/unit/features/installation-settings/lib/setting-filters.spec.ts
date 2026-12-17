import { describe, expect, it } from 'vitest';

import {
  matchesFilter,
  matchesSearch,
  visibleSettings,
} from '@/features/installation-settings/lib/setting-filters';
import type {
  Setting,
  SettingTexts,
} from '@/features/installation-settings/types/installation-settings';
import { aSetting } from '../../../../support/installation-settings';

const changed = aSetting({ key: 'A', revision: '2', source: 'database' });
const untouched = aSetting({ key: 'B', source: 'environment' });
const restart = aSetting({ key: 'C', apply: 'restart', source: 'default' });
const file = aSetting({ key: 'D', apply: 'file', fileReason: 'stack', source: 'environment' });
const rejected = aSetting({
  key: 'E',
  rejectedAtBoot: 'invalid',
  revision: '1',
  source: 'environment',
});
const line = aSetting({ key: 'F', source: 'commandLine', commandLineValue: '1' });
const all = [changed, untouched, restart, file, rejected, line];

const keysOf = (settings: readonly Setting[]): string[] => settings.map((setting) => setting.key);

describe('the cuts of the list — S-86, S-138', () => {
  it.each([
    ['all', ['A', 'B', 'C', 'D', 'E', 'F']],
    ['changed', ['A', 'E']],
    ['runtime', ['A', 'B', 'E', 'F']],
    ['restart', ['C']],
    ['file', ['D']],
    ['rejected', ['E']],
    ['commandLine', ['F']],
    ['database', ['A']],
    ['environment', ['B', 'D', 'E']],
    ['default', ['C']],
  ] as const)('"%s" keeps %j', (filter, keys) => {
    expect(keysOf(all.filter((setting) => matchesFilter(setting, filter)))).toEqual(keys);
  });
});

describe('the search — S-85', () => {
  const texts: SettingTexts = {
    name: 'Máximo de sessões simultâneas',
    help: 'Limite superior de sessões do agente.',
    impact: 'Subir gasta mais memória.',
  };
  const setting = aSetting({ key: 'RC_SESSION_MAX_CONCURRENT' });

  it.each([
    ['the friendly name', 'simultâneas'],
    ['the variable', 'session_max'],
    ['what it is for', 'limite superior'],
    ['what it does', 'memória'],
    ['accents ignored', 'sessoes simultaneas'],
    ['accents typed where the text has none', 'superiór'],
    ['case ignored', 'MAXIMO'],
    ['spaces around it trimmed', '  memoria  '],
  ])('finds by %s', (_how, query) => {
    expect(matchesSearch(setting, texts, query)).toBe(true);
  });

  it('answers everything to the empty search, and blanks count as empty', () => {
    expect(matchesSearch(setting, texts, '')).toBe(true);
    expect(matchesSearch(setting, texts, '   ')).toBe(true);
  });

  it('does not find what none of the four says', () => {
    expect(matchesSearch(setting, texts, 'websocket')).toBe(false);
  });
});

describe('what a group still shows — S-100, S-141', () => {
  const textsOf = (setting: Setting): SettingTexts => ({
    name: `name ${setting.key}`,
    help: setting.key === 'C' ? 'about restarts' : '',
    impact: '',
  });

  it('applies the filter and the search together', () => {
    expect(keysOf(visibleSettings(all, 'all', 'restarts', textsOf))).toEqual(['C']);
    expect(keysOf(visibleSettings(all, 'changed', 'name', textsOf))).toEqual(['A', 'E']);
    expect(visibleSettings(all, 'restart', 'name a', textsOf)).toEqual([]);
  });

  it('answers a few hundred variables in memory, at once', () => {
    const many = Array.from({ length: 300 }, (_, index) =>
      aSetting({ key: `RC_VAR_${String(index)}` }),
    );
    const started = performance.now();
    const found = visibleSettings(many, 'all', 'var_29', textsOf);
    expect(performance.now() - started).toBeLessThan(1_000);
    expect(keysOf(found)).toEqual([
      'RC_VAR_29',
      ...Array.from({ length: 10 }, (_, i) => `RC_VAR_29${String(i)}`),
    ]);
  });
});
