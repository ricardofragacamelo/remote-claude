import { describe, expect, it } from 'vitest';

import { reviewOf } from '@/features/workflow/lib/activation-review';
import { sensitiveLines } from '@/features/workflow/lib/sensitive';

const TEXT = [
  'name: Work',
  'engine: other',
  'limits:',
  '  timeout: 12h # the night',
  '  maxSessions: 3',
  'responders:',
  '  architect:',
  '    prompt: |',
  '      fake:',
  '        action: notify',
  'steps:',
  '  plan: # first',
  '    action: session.start',
  '    permissions: auto',
  '    allow:',
  '      - { kind: shell, command: "git diff" }',
  "      - { command: 'npm, then test', kind: shell }",
  '  loop:',
  '    action: repeat',
  '    workspace: /srv',
  '    steps:',
  '      fix:',
  '        action: session.start',
  '        permissions: rules-only',
  '        allow:',
  '          - kind: shell',
  '            command: git diff',
  '          - under: /srv/app',
  '            kind: file.edit',
  '          - kind: shell',
  '  check:',
  '    action: verify',
  '    command: "make {{ inputs.target }}"',
].join('\n');

describe('what turning a version on hands out — plan 36, D-52', () => {
  it('sums every grant up once, with how many steps say it — S-163', () => {
    expect(reviewOf(TEXT).grants).toEqual([
      { kind: 'shell', scope: 'git diff', steps: 2 },
      { kind: 'shell', scope: 'npm, then test', steps: 1 },
      { kind: 'file.edit', scope: '/srv/app', steps: 1 },
      { kind: null, scope: 'make {{ inputs.target }}', steps: 1 },
    ]);
  });

  it('gives each step its own lines, the innermost one first served, and never a step of a prompt — S-164', () => {
    expect(
      reviewOf(TEXT).steps.map(({ name, action, permissions, grants }) => [
        name,
        action,
        permissions,
        grants,
      ]),
    ).toEqual([
      [null, null, null, 0],
      ['plan', 'session.start', 'auto', 2],
      ['loop', 'repeat', null, 0],
      ['fix', 'session.start', 'rules-only', 3],
      ['check', 'verify', null, 0],
    ]);
  });

  it('never leaves a line out, and hands over as written what it cannot sum up — S-164', () => {
    const review = reviewOf(TEXT);

    expect(review.steps.flatMap(({ lines }) => lines).map(({ line }) => line)).toEqual(
      sensitiveLines(TEXT).map(({ line }) => line),
    );
    expect(review.unread.map(({ text }) => text)).toEqual(['- kind: shell']);
  });

  it('reads an allow list written on one line', () => {
    const text =
      'steps:\n  a:\n    action: session.start\n    allow: [{ kind: shell, command: "a }" }, { kind: file.read, under: /b }]';

    expect(reviewOf(text).grants.map(({ kind, scope }) => [kind, scope])).toEqual([
      ['shell', 'a }'],
      ['file.read', '/b'],
    ]);
  });

  it.each([
    [TEXT, ['maxCostUsd']],
    ['name: x\nlimits: { maxCostUsd: 5, timeout: 1h }', []],
    ['limits: { maxCostUsd: "{{ inputs.budget }}" }\nname: x', ['timeout']],
    [
      'limits:\n  # timeout: 1h\n  maxSessions: 1\nsteps:\n  a:\n    timeout: 5m',
      ['timeout', 'maxCostUsd'],
    ],
    ['', ['timeout', 'maxCostUsd']],
  ])(
    'says which limits of time and cost the text leaves out — plan 32, S-265 (%#)',
    (text, unset) => {
      expect(reviewOf(text).unlimited).toEqual(unset);
    },
  );
});
