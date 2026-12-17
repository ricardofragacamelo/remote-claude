import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  buildEnvFile,
  fileValueOf,
  quoteValue,
} from '@/features/installation-settings/lib/env-file';
import type { EnvFileWords } from '@/features/installation-settings/lib/env-file';
import { aSetting, aView } from '../../../../support/installation-settings';

const WORDS: EnvFileWords = {
  header: ['Generated.', 'Precedence.'],
  groupTitle: (id, engine) => (engine === null ? `Group ${id}` : `Group ${id} of ${engine}`),
  settingName: (setting) => `Name of ${setting.id}`,
  secretFill: 'Secret: fill in.',
  fromCommandLine: 'From the command line.',
  codeDefault: 'Not set: code default.',
};

/** The lines of the file that are not comments nor blank. */
const assignments = (file: string): string[] =>
  file.split('\n').filter((line) => line !== '' && !line.startsWith('#'));

describe('the value of a variable in the file — ADR-033', () => {
  it('takes the command line first, even over a stored value — S-112', () => {
    expect(
      fileValueOf(aSetting({ commandLineValue: '1', storedValue: '2', environmentValue: '3' })),
    ).toEqual({ value: '1', fromCommandLine: true });
  });

  it('takes the stored value, a pending restart one included, over the environment — S-112', () => {
    expect(
      fileValueOf(
        aSetting({ apply: 'restart', pending: true, storedValue: '2', environmentValue: '3' }),
      ),
    ).toEqual({ value: '2', fromCommandLine: false });
  });

  it('takes the environment when nothing is stored — S-113', () => {
    expect(fileValueOf(aSetting({ environmentValue: '3' }))).toEqual({
      value: '3',
      fromCommandLine: false,
    });
  });

  it('skips a stored value the boot refused, and falls back to the environment', () => {
    expect(
      fileValueOf(aSetting({ storedValue: '1', rejectedAtBoot: 'invalid', environmentValue: '9' })),
    ).toEqual({ value: '9', fromCommandLine: false });
  });

  it('keeps a stored "" as the value "empty", not as the lack of one — S-116', () => {
    expect(fileValueOf(aSetting({ storedValue: '', environmentValue: '48h' }))).toEqual({
      value: '',
      fromCommandLine: false,
    });
  });

  it('has no value with nothing anywhere', () => {
    expect(fileValueOf(aSetting())).toEqual({ value: null, fromCommandLine: false });
  });
});

describe('a value written so it reads back as it is — S-117', () => {
  it.each([
    ['48h', '48h'],
    ['', ''],
    ['two words', "'two words'"],
    ['a#b', "'a#b'"],
    ['say "hi"', `'say "hi"'`],
    ['back\\slash', "'back\\slash'"],
    ["it's", `"it's"`],
    [`both ' and "`, '`both \' and "`'],
    ["it's \\n", "`it's \\n`"],
  ])('writes %j as %s', (value, written) => {
    expect(quoteValue(value)).toBe(written);
  });
});

describe('the file the configuration makes — ADR-033', () => {
  const view = aView([
    aSetting({
      key: 'A_COST',
      id: 'cost',
      group: 'workflows',
      storedValue: '5',
      environmentValue: '10',
    }),
    aSetting({
      key: 'A_AUDIENCE',
      id: 'audience',
      group: 'workflows',
      apply: 'restart',
      pending: true,
      storedValue: 'new',
      environmentValue: 'old',
    }),
    aSetting({ key: 'B_LEVEL', id: 'level', group: 'logs', environmentValue: 'debug' }),
    aSetting({ key: 'B_LINE', id: 'line', group: 'logs', commandLineValue: 'warn' }),
    aSetting({ key: 'B_DEFAULT', id: 'byDefault', group: 'logs', codeDefault: 'info' }),
    aSetting({ key: 'B_NOTHING', id: 'nothing', group: 'logs' }),
    aSetting({
      key: 'B_CEILING',
      id: 'ceiling',
      group: 'logs',
      storedValue: '',
      environmentValue: '48h',
    }),
    aSetting({
      key: 'C_PASSWORD',
      id: 'password',
      group: 'db',
      apply: 'file',
      fileReason: 'database',
      secret: true,
      secretSet: true,
      environmentValue: 'set',
      effectiveValue: 'set',
    }),
    aSetting({
      key: 'D_MODEL',
      id: 'model',
      group: 'engineOwn',
      engine: 'acme',
      environmentValue: 'm',
    }),
  ]);
  const file = buildEnvFile(view, WORDS);

  it('starts with the header, then every group of the list in order, each with its title — S-111', () => {
    const lines = file.split('\n');
    expect(lines.slice(0, 3)).toEqual(['# Generated.', '# Precedence.', '']);
    const titles = lines.filter((line) => line.startsWith('# --- '));
    expect(titles).toEqual([
      '# --- Group workflows ---',
      '# --- Group logs ---',
      '# --- Group db ---',
      '# --- Group engineOwn of acme ---',
    ]);
  });

  it('writes every variable, in the order of the list, under its friendly name — S-111', () => {
    const keys = assignments(file).map((line) => line.split('=')[0]);
    expect(keys).toEqual([
      'A_COST',
      'A_AUDIENCE',
      'B_LEVEL',
      'B_LINE',
      'B_CEILING',
      'C_PASSWORD',
      'D_MODEL',
    ]);
    expect(file).toContain('# Name of cost\nA_COST=5\n');
  });

  it('writes the stored value, a pending one too, and the command line with its origin — S-112', () => {
    expect(file).toContain('A_AUDIENCE=new\n');
    expect(file).toContain('# Name of line\n# From the command line.\nB_LINE=warn\n');
  });

  it('writes the environment when nothing is stored — S-113', () => {
    expect(file).toContain('# Name of level\nB_LEVEL=debug\n');
  });

  it('comments one with no value with the code default, and an empty one without — S-114', () => {
    expect(file).toContain('# Name of byDefault\n# Not set: code default.\n# B_DEFAULT=info\n');
    expect(file).toContain('# Name of nothing\n# Not set: code default.\n# B_NOTHING=\n');
  });

  it('writes a secret empty with the request to fill it, never its value — S-115', () => {
    expect(file).toContain('# Name of password\n# Secret: fill in.\nC_PASSWORD=\n');
    expect(file).not.toMatch(/C_PASSWORD=set/);
  });

  it('writes a stored "" bare, with no comment — S-116', () => {
    expect(file).toContain('# Name of ceiling\nB_CEILING=\n');
  });

  it('ends with one line break, and uses \\n only', () => {
    expect(file.endsWith('\n')).toBe(true);
    expect(file.endsWith('\n\n')).toBe(false);
    expect(file).not.toContain('\r');
  });

  it('is the same file, byte for byte, when built twice from the same list — S-121', () => {
    expect(buildEnvFile(view, WORDS)).toBe(file);
  });

  it('writes the header alone for an empty list', () => {
    expect(buildEnvFile(aView([]), WORDS)).toBe('# Generated.\n# Precedence.\n');
  });
});

describe('the file read back by Node — S-117', () => {
  let folder: string | null = null;
  const tricky: Record<string, string> = {
    RC_S117_SPACES: 'two words here',
    RC_S117_HASH: 'value # not a comment',
    RC_S117_SINGLE: "it's",
    RC_S117_DOUBLE: 'say "hi"',
    RC_S117_BACKSLASH: 'C:\\path\\n',
    RC_S117_BOTH: `both ' and "`,
    RC_S117_ALL: `all ' " \\`,
    RC_S117_EMPTY: '',
    RC_S117_LEADING: '  padded  ',
    RC_S117_EQUALS: 'a=b=c',
    RC_S117_DOLLAR: '$HOME',
  };

  afterEach(() => {
    for (const key of Object.keys(tricky)) {
      Reflect.deleteProperty(process.env, key);
    }
    if (folder !== null) rmSync(folder, { recursive: true, force: true });
    folder = null;
  });

  it('gives the same values for spaces, "#", quotes, backslashes and empty', () => {
    const view = aView(
      Object.entries(tricky).map(([key, value]) =>
        aSetting({ key, id: key, group: 'tricky', storedValue: value }),
      ),
    );
    folder = mkdtempSync(join(tmpdir(), 'rc-env-file-'));
    const path = join(folder, '.env');
    writeFileSync(path, buildEnvFile(view, WORDS), 'utf8');

    process.loadEnvFile(path);

    for (const [key, value] of Object.entries(tricky)) {
      expect(process.env[key], key).toBe(value);
    }
  });
});
