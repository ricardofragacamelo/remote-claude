import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import en from '@/shared/i18n/locales/en.json';
import ptBR from '@/shared/i18n/locales/pt-BR.json';

type Catalogue = Readonly<Record<string, unknown>>;

/** The texts under a dotted path of a catalogue, or an empty record. */
function under(catalogue: Catalogue, path: string): Readonly<Record<string, string>> {
  const found = path
    .split('.')
    .reduce<unknown>((node, part) => (node as Catalogue | undefined)?.[part], catalogue);
  return (found ?? {}) as Readonly<Record<string, string>>;
}

/** The title of each group of `.env.example`, as its section header writes it. */
function headers(): string[] {
  const example = readFileSync(
    resolve(import.meta.dirname, '../../../../../../.env.example'),
    'utf8',
  );
  return [...example.matchAll(/^# --- (.+?) -+\s*$/gm)].map((match) => match[1] ?? '');
}

/** The id the catalogue gives a header: the words, camelCased, without what is in parentheses. */
function idOf(header: string): string {
  const words = header
    .replace(/\(.*?\)/g, '')
    .split(/[^A-Za-z]+/)
    .filter((word) => word !== '')
    .map((word) => word.toLowerCase());
  return words
    .map((word, index) => (index === 0 ? word : word[0]!.toUpperCase() + word.slice(1)))
    .join('');
}

/** The groups an engine's extension owns, by engine: `engines.<engine>.envGroup`. */
function engineGroups(catalogue: Catalogue): [string, string[]][] {
  return Object.keys(under(catalogue, 'engines'))
    .map((engine): [string, string[]] => [
      engine,
      Object.keys(under(catalogue, `engines.${engine}.envGroup`)),
    ])
    .filter(([, groups]) => groups.length > 0);
}

describe('every group the catalogue can send has its texts — S-142', () => {
  const core = Object.keys(under(en, 'envVars.group'));
  const owned = engineGroups(en).flatMap(([, groups]) => groups);

  it('names every group of .env.example, the core ones by their header, the rest by an engine', () => {
    const ids = headers().map(idOf);
    const ofTheCore = ids.filter((id) => core.includes(id));

    expect(ofTheCore).toEqual(core);
    expect(ids.length).toBe(core.length + owned.length);
  });

  it.each([
    ['en', en],
    ['pt-BR', ptBR],
  ] as const)('gives each core group a title and an explanation in %s', (_locale, catalogue) => {
    const titles = under(catalogue, 'envVars.group');
    const helps = under(catalogue, 'envVars.groupHelp');

    expect(Object.keys(titles).sort()).toEqual([...core].sort());
    expect(Object.keys(helps).sort()).toEqual([...core].sort());
    for (const id of core) {
      expect(titles[id]?.trim(), id).not.toBe('');
      expect(helps[id]?.trim(), id).not.toBe('');
    }
  });

  it.each([
    ['en', en],
    ['pt-BR', ptBR],
  ] as const)(
    'gives each group of an engine a title and an explanation in %s',
    (_locale, catalogue) => {
      for (const [engine, groups] of engineGroups(en)) {
        const titles = under(catalogue, `engines.${engine}.envGroup`);
        const helps = under(catalogue, `engines.${engine}.envGroupHelp`);
        for (const id of groups) {
          expect(titles[id]?.trim(), `${engine}.${id}`).toBeTruthy();
          expect(helps[id]?.trim(), `${engine}.${id}`).toBeTruthy();
        }
      }
    },
  );

  it('writes the two languages differently — a title copied untranslated is a forgotten one', () => {
    const titles = under(ptBR, 'envVars.groupHelp');
    const same = core.filter((id) => titles[id] === under(en, 'envVars.groupHelp')[id]);
    expect(same).toEqual([]);
  });
});
