import { describe, expect, it } from 'vitest';

import {
  ATTACHMENT_MAX_BYTES,
  changedBesidesDescription,
  cutDescription,
  DESCRIPTION_MAX,
  FINDING_TEXT_MAX,
  FINDINGS_MAX,
  findingsOf,
  focusedStep,
  readAttachments,
  stepPathIn,
  withDescription,
} from '@application/workflow';
import type { BuilderFileReading } from '@application/workflow';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';

const TEXT = `format: remote-claude/workflow@1
name: "Notify" # the team
trigger: { on: manual }
steps:
  hello:
    action: notify
    message: "hi"
  each:
    action: foreach
    steps:
      inside:
        action: notify
        message: "in"
`;

/** [text] read: what it says, and where each part of it is. */
function read(text: string) {
  const reading = new YamlWorkflowSourceReader().read(text);
  if (reading.kind !== 'read') {
    throw new Error('the text of the test does not read');
  }
  return { raw: reading.value as Record<string, unknown>, span: reading.span };
}

describe('the files a request mentions — plan 41, B-04', () => {
  const where = { userId: 'u', workspace: '/srv/app' };

  /** Files by path: a size, or why each is refused. */
  function folder(
    files: Record<string, number | Extract<BuilderFileReading, { kind: 'refused' }>>,
  ) {
    const asked: string[] = [];
    return {
      asked,
      read: (_user: string, _workspace: string, path: string): Promise<BuilderFileReading> => {
        asked.push(path);
        const file = files[path];
        if (file === undefined) {
          return Promise.resolve({ kind: 'refused', refusal: 'missing' });
        }
        return Promise.resolve(
          typeof file === 'number' ? { kind: 'read', text: 'x'.repeat(file), bytes: file } : file,
        );
      },
    };
  }

  it('takes one of exactly 64 KiB, and each file once — S-14, S-64', async () => {
    const files = folder({ 'a.txt': ATTACHMENT_MAX_BYTES });
    const read = await readAttachments(files, where, ['a.txt', 'a.txt']);
    expect(read).toHaveLength(1);
    expect(read[0]).toMatchObject({ path: 'a.txt', bytes: ATTACHMENT_MAX_BYTES });
    expect(files.asked).toEqual(['a.txt']);
  });

  it('refuses one byte more, naming the file and the ceiling — S-15', async () => {
    await expect(
      readAttachments(folder({ 'a.txt': ATTACHMENT_MAX_BYTES + 1 }), where, ['a.txt']),
    ).rejects.toMatchObject({
      code: 'WORKFLOW_BUILDER_ATTACHMENT_TOO_LARGE',
      params: { file: 'a.txt', limit: 64 },
    });
  });

  it('takes 192 KiB together, and refuses a byte more — S-16', async () => {
    const full = {
      a: ATTACHMENT_MAX_BYTES,
      b: ATTACHMENT_MAX_BYTES,
      c: ATTACHMENT_MAX_BYTES,
      d: 1,
    };
    await expect(readAttachments(folder(full), where, ['a', 'b', 'c'])).resolves.toHaveLength(3);
    await expect(readAttachments(folder(full), where, ['a', 'b', 'c', 'd'])).rejects.toMatchObject({
      code: 'WORKFLOW_BUILDER_ATTACHMENTS_TOO_LARGE',
      params: { file: 'd', limit: 192 },
    });
  });

  it.each([
    ['tooLarge', 'WORKFLOW_BUILDER_ATTACHMENT_TOO_LARGE'],
    ['outside', 'WORKFLOW_BUILDER_ATTACHMENT_OUTSIDE'],
    ['notText', 'WORKFLOW_BUILDER_ATTACHMENT_REFUSED'],
    ['missing', 'WORKFLOW_BUILDER_ATTACHMENT_MISSING'],
  ] as const)('says why the folder refused: %s — S-17…S-19, S-23', async (refusal, code) => {
    await expect(
      readAttachments(folder({ x: { kind: 'refused', refusal } }), where, ['x']),
    ).rejects.toMatchObject({ code, params: { file: 'x' } });
  });
});

describe('a step of the text — plan 41, S-11', () => {
  it('is found at the top and inside a group, with its lines', () => {
    const check = read(TEXT);
    expect(stepPathIn(check.raw, 'hello')).toEqual(['steps', 'hello']);
    expect(stepPathIn(check.raw, 'inside')).toEqual(['steps', 'each', 'steps', 'inside']);
    expect(focusedStep(TEXT, check, 'hello')?.excerpt).toBe(
      '  hello:\n    action: notify\n    message: "hi"',
    );
  });

  it('is nothing when the text does not have it, has no steps, or did not read', () => {
    const check = read(TEXT);
    expect(focusedStep(TEXT, check, 'gone')).toBeNull();
    expect(stepPathIn({ steps: ['a'] }, 'a')).toBeNull();
    expect(stepPathIn({ steps: { a: 'text' } }, 'b')).toBeNull();
    expect(focusedStep(TEXT, { raw: null, span: null }, 'hello')).toBeNull();
    expect(focusedStep(TEXT, { raw: check.raw, span: null }, 'hello')).toBeNull();
  });
});

describe('the findings of a review — plan 41, B-05', () => {
  const { raw } = read(TEXT);

  it('keeps how serious, the step and the text — S-24', () => {
    expect(
      findingsOf(
        [
          { severity: 'high', step: 'hello', text: ' no ceiling ' },
          { severity: 'medium', step: null, text: 'cost' },
          { severity: 'low', step: 'inside', text: 'minor' },
        ],
        raw,
      ).findings,
    ).toEqual([
      { severity: 'high', step: 'hello', text: 'no ceiling' },
      { severity: 'medium', step: null, text: 'cost' },
      { severity: 'low', step: 'inside', text: 'minor' },
    ]);
  });

  it('keeps one in a step that is not there without it, the name in the text — S-25', () => {
    expect(findingsOf([{ severity: 'high', step: 'ghost', text: 'loops' }], raw).findings).toEqual([
      { severity: 'high', step: null, text: 'ghost: loops' },
    ]);
    expect(
      findingsOf([{ severity: 'high', step: 'ghost', text: 'x' }], null).findings[0]?.step,
    ).toBe('ghost');
  });

  it('keeps 20 of 25, says how many came, and cuts a long one — S-26', () => {
    const many = Array.from({ length: 25 }, () => ({
      severity: 'low',
      step: '',
      text: 'x'.repeat(600),
    }));
    const reading = findingsOf(many, raw);
    expect(reading.answered).toBe(25);
    expect(reading.findings).toHaveLength(FINDINGS_MAX);
    expect(reading.findings[0]).toEqual({
      severity: 'low',
      step: null,
      text: 'x'.repeat(FINDING_TEXT_MAX),
    });
  });

  it('is empty for none, and leaves out what is no finding; a severity unknown is low — S-27', () => {
    expect(findingsOf(undefined, raw).findings).toEqual([]);
    expect(findingsOf([null, 'text', { text: ' ' }, { text: 4 }], raw)).toEqual({
      findings: [],
      answered: 0,
    });
    expect(findingsOf([{ severity: 'awful', text: 'x' }], raw).findings[0]?.severity).toBe('low');
  });
});

describe('a description, and nothing else — plan 41, B-03, B-15', () => {
  it('tells what a proposal changed besides it: the top, and the steps by name — S-12', () => {
    const { raw } = read(TEXT);
    const steps = raw['steps'] as Record<string, unknown>;
    expect(changedBesidesDescription(raw, { ...raw, description: 'new' })).toEqual([]);
    expect(
      changedBesidesDescription(raw, {
        ...raw,
        name: 'Other',
        steps: { hello: { action: 'notify', message: 'bye' }, each: steps['each'] },
      }),
    ).toEqual(['name', 'steps.hello']);
    expect(changedBesidesDescription(raw, { ...raw, steps: null })).toEqual(['steps']);
  });

  it('takes the order of the keys as no change', () => {
    expect(
      changedBesidesDescription(
        { steps: { a: { action: 'notify', message: 'm' } } },
        { steps: { a: { message: 'm', action: 'notify' } } },
      ),
    ).toEqual([]);
  });

  it('writes the line after the name when there is none, the rest byte by byte — S-87', () => {
    expect(withDescription(TEXT, read(TEXT).span, 'Tells the "team"')).toBe(
      TEXT.replace(
        'name: "Notify" # the team\n',
        'name: "Notify" # the team\ndescription: "Tells the \\"team\\""\n',
      ),
    );
  });

  it('changes only the lines of the one there is, whatever it takes — S-85', () => {
    for (const before of [
      'description: old',
      'description: >\n  an old\n  one',
      'description: |\n  old',
    ]) {
      const text = TEXT.replace('trigger:', `${before}\ntrigger:`);
      expect(withDescription(text, read(text).span, 'new')).toBe(
        TEXT.replace('trigger:', 'description: "new"\ntrigger:'),
      );
    }
  });

  it('keeps the line ends of the text', () => {
    const text = TEXT.replaceAll('\n', '\r\n');
    expect(withDescription(text, read(text).span, 'new')).toContain('\r\ndescription: "new"\r\n');
  });

  it('gives up on a text that has no name, or did not read', () => {
    expect(withDescription('steps: {}\n', read('steps: {}\n').span, 'new')).toBeNull();
    expect(withDescription('x', null, 'new')).toBeNull();
  });

  it('cuts one of 600 characters at 500, never in the middle of one — S-84', () => {
    expect(cutDescription('x'.repeat(600))).toHaveLength(DESCRIPTION_MAX);
    expect([...cutDescription('🙂'.repeat(600))]).toHaveLength(DESCRIPTION_MAX);
    expect(cutDescription('  short ')).toBe('short');
  });
});
