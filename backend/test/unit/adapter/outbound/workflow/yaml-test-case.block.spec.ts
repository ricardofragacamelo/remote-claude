import { describe, expect, it } from 'vitest';

import { YamlTestCaseBlock } from '@adapter/outbound/workflow/yaml-test-case.block';
import type { TestCaseFields } from '@application/workflow';

const TEXT = `format: remote-claude/workflow@1
name: Flow # the name
trigger: { on: manual }
steps:
  a: { action: notify, message: a }
`;

const HAPPY: TestCaseFields = {
  name: 'happy',
  inputs: { repo: 'acme' },
  choices: [
    { key: 'check/-/1', branch: 0 },
    { key: 'steps.check.output.ok', value: 'true' },
  ],
  failures: ['a'],
  from: 'a',
  expectedPath: ['a'],
};

const BARE: TestCaseFields = {
  name: 'bare',
  inputs: {},
  choices: [],
  failures: [],
  from: null,
  expectedPath: null,
};

describe('the test cases in the file of a workflow — plan 42, B-05, D-18', () => {
  const block = new YamlTestCaseBlock();

  it('writes nothing with no case, and the block at the end with some — S-140', () => {
    expect(block.append(TEXT, [])).toBe(TEXT);
    const written = block.append(TEXT.trimEnd(), [HAPPY, BARE]);

    expect(written.startsWith(`${TEXT.trimEnd()}\ntestCases:`)).toBe(true);
    expect(written).toContain('- name: bare\n');
    expect(written).not.toContain('expectedPath: null');
  });

  it('takes the cases back out, the rest of the text byte for byte — S-40', () => {
    const taken = block.take(block.append(TEXT, [HAPPY, BARE]));

    expect(taken.text).toBe(TEXT);
    expect(taken.cases).toEqual([HAPPY, BARE]);
  });

  it('takes a block out of the middle of the text too', () => {
    const middle = TEXT.replace('steps:', 'testCases:\n  - name: mid\nsteps:');
    const taken = block.take(middle);

    expect(taken.text).toBe(TEXT);
    expect(taken.cases.map((testCase) => testCase.name)).toEqual(['mid']);
  });

  it('leaves a file with no block, one that is no map, and one that is no YAML alone — S-140', () => {
    expect(block.take(TEXT)).toEqual({ text: TEXT, cases: [] });
    expect(block.take('- a list')).toEqual({ text: '- a list', cases: [] });
    expect(block.take('key: [unclosed')).toEqual({ text: 'key: [unclosed', cases: [] });
  });

  it('keeps only the cases it can carry, at most 50', () => {
    const wrong = [
      'name: ""',
      `name: ${'x'.repeat(81)}`,
      'name: a\n    inputs: [1]',
      'name: b\n    choices: [{ branch: 0 }]',
      'name: c\n    choices: [{ key: k, branch: 0, value: v }]',
      'name: d\n    choices: [{ key: k, branch: 0.5 }]',
      'name: e\n    failures: [1]',
      'name: f\n    from: 3',
      'name: g\n    expectedPath: x',
      '7',
      'inputs: {}',
    ];
    const text = `${TEXT}testCases:\n${wrong.map((each) => `  - ${each}`).join('\n')}\n  - name: kept\n`;
    expect(block.take(text).cases.map((testCase) => testCase.name)).toEqual(['kept']);

    const many = Array.from({ length: 51 }, (_, index) => `  - name: c${String(index)}`);
    expect(block.take(`${TEXT}testCases:\n${many.join('\n')}\n`).cases).toHaveLength(50);
    expect(block.take(`${TEXT}testCases: nothing\n`)).toEqual({ text: TEXT, cases: [] });
    expect(block.take(`${TEXT}testCases:\n`)).toEqual({ text: TEXT, cases: [] });
  });
});
