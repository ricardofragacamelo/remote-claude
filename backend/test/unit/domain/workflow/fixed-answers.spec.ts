import { describe, expect, it } from 'vitest';

import { fixedAnswersFor } from '@domain/workflow';

/** The interaction a run's trigger carries: four questions, the third a multiple one. */
const INTERACTION = {
  kind: 'question',
  malformed: false,
  questions: [
    {
      id: 'q1',
      header: 'Packages',
      multiSelect: false,
      options: [{ label: 'pnpm' }, { label: 'npm' }],
    },
    {
      id: 'q2',
      header: 'Runtime',
      multiSelect: false,
      options: [{ label: 'node' }, { label: 'deno' }],
    },
    {
      id: 'q3',
      header: 'Checks',
      multiSelect: true,
      options: [{ label: 'Lint' }, { label: 'Tests' }, { label: 'Types' }],
    },
    {
      id: 'q4',
      header: 'Ship',
      multiSelect: false,
      options: [{ label: 'Yes' }, { label: 'No' }],
    },
  ],
};

const ALL = { Packages: 'pnpm', Runtime: 'node', Checks: ['Lint', 'Tests'], Ship: 'Yes' };

describe('the answers a step writes, against the question asked — plan 35, B-11', () => {
  it('answers every question by its header, in the request`s order — S-58, S-63', () => {
    expect(fixedAnswersFor(ALL, INTERACTION)).toEqual({
      answers: [
        { questionId: 'q1', selected: ['pnpm'], other: null },
        { questionId: 'q2', selected: ['node'], other: null },
        { questionId: 'q3', selected: ['Lint', 'Tests'], other: null },
        { questionId: 'q4', selected: ['Yes'], other: null },
      ],
    });
  });

  it('names a question by its position too — S-59', () => {
    const byPosition = { Packages: 'pnpm', q2: 'deno', Checks: ['Lint'], Ship: 'No' };

    expect(fixedAnswersFor(byPosition, INTERACTION)).toMatchObject({
      answers: expect.arrayContaining([{ questionId: 'q2', selected: ['deno'], other: null }]),
    });
  });

  it('takes a list on a multiple question, and a free answer as `{ other }` — S-60', () => {
    const answers = fixedAnswersFor({ ...ALL, Ship: { other: ' later ' } }, INTERACTION);

    expect(answers).toMatchObject({
      answers: expect.arrayContaining([
        { questionId: 'q3', selected: ['Lint', 'Tests'], other: null },
        { questionId: 'q4', selected: [], other: 'later' },
      ]),
    });
  });

  it.each([
    ['a label that is not an option', { ...ALL, Packages: 'yarn' }, 'notAnOption', 'Packages'],
    [
      'two choices on a single one',
      { ...ALL, Packages: ['pnpm', 'npm'] },
      'tooManyChoices',
      'Packages',
    ],
    ['a header nobody asked', { ...ALL, Editor: 'vim' }, 'questionUnknown', 'Editor'],
    [
      'a question left out',
      { Packages: 'pnpm', Runtime: 'node', Checks: ['Lint'] },
      'questionUnanswered',
      'Ship',
    ],
    ['an empty free answer', { ...ALL, Ship: { other: ' ' } }, 'shape', 'Ship'],
    ['a number', { ...ALL, Ship: 3 }, 'shape', 'Ship'],
  ])('refuses %s — S-61, S-62, S-63', (_case, written, problem, question) => {
    expect(fixedAnswersFor(written, INTERACTION)).toEqual({ problem, question });
  });

  it('refuses a header asked twice in the same request — S-62', () => {
    const twice = {
      ...INTERACTION,
      questions: [INTERACTION.questions[0], { ...INTERACTION.questions[1], header: 'Packages' }],
    };

    expect(fixedAnswersFor({ Packages: 'pnpm' }, twice)).toEqual({
      problem: 'headerRepeated',
      question: 'Packages',
    });
  });

  it('refuses answers that are not a map, and a request that is not a question — S-64', () => {
    expect(fixedAnswersFor(['pnpm'], INTERACTION)).toEqual({ problem: 'shape', question: null });
    expect(fixedAnswersFor(ALL, { kind: 'plan', markdown: '# Plan' })).toEqual({
      problem: 'notAQuestion',
      question: null,
    });
    expect(fixedAnswersFor(ALL, { kind: 'question', questions: [] })).toMatchObject({
      problem: 'notAQuestion',
    });
  });

  it('reads a question whose options are not a list as one with no option', () => {
    expect(
      fixedAnswersFor(
        { Packages: 'pnpm' },
        { kind: 'question', questions: [{ id: 'q1', header: 'Packages', options: null }] },
      ),
    ).toEqual({ problem: 'notAnOption', question: 'Packages' });
  });
});
