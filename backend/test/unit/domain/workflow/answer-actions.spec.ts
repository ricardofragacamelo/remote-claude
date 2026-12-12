import { describe, expect, it } from 'vitest';

import { respondWithinOf, validateSemantics } from '@domain/workflow';
import type { InstallationSnapshot } from '@domain/workflow';
import { ALL_CAPABILITIES } from '../../../support/builders/session.builder';
import { definitionOf, keysOf, snapshot, workflowText } from '../../../support/workflow/workflows';

const ON_QUESTION = 'trigger: { on: session.questionAsked }';
const ON_PLAN = 'trigger: { on: session.planProposed }';

function errorsOf(body: string, head: string, installation: InstallationSnapshot = snapshot()) {
  return keysOf(
    validateSemantics(definitionOf(workflowText(body, head)).definition, installation).errors,
  );
}

function warningsOf(body: string, head: string, installation: InstallationSnapshot = snapshot()) {
  return keysOf(
    validateSemantics(definitionOf(workflowText(body, head)).definition, installation).warnings,
  );
}

const answer = (fields: string) => `steps:\n  answer:\n    action: question.answer\n${fields}`;
const decide = (fields: string) => `steps:\n  decide:\n    action: plan.decide\n${fields}`;

describe('the answer steps in the validation — plan 35, B-09', () => {
  it('accepts a fixed answer, a `from` and a responder under the question`s trigger — S-42', () => {
    expect(errorsOf(answer('    answers: { Packages: pnpm }'), ON_QUESTION)).toEqual([]);
    expect(
      errorsOf(answer('    answers: { q1: [Lint, Tests], q2: { other: bun } }'), ON_QUESTION),
    ).toEqual([]);
    expect(
      errorsOf(answer('    responder: { prompt: You are the architect }'), ON_QUESTION),
    ).toEqual([]);
  });

  it('refuses a refusal of a plan that does not say why — S-43', () => {
    expect(errorsOf(decide('    decision: reject'), ON_PLAN)).toEqual([
      'workflow.error.rejectWithoutReason',
    ]);
    expect(errorsOf(decide('    decision: reject\n    reason: " "'), ON_PLAN)).toEqual([
      'workflow.error.rejectWithoutReason',
    ]);
    expect(errorsOf(decide('    decision: reject\n    reason: skips the tests'), ON_PLAN)).toEqual(
      [],
    );
    expect(errorsOf(decide('    decision: approve'), ON_PLAN)).toEqual([]);
  });

  it('refuses an answer under a trigger that has no request to answer — S-44', () => {
    expect(
      errorsOf(answer('    answers: { Packages: pnpm }'), 'trigger: { on: manual }'),
    ).toContain('workflow.error.answerActionNotForTrigger');
    expect(
      errorsOf(answer('    answers: { Packages: pnpm }'), 'trigger: { on: session.turnCompleted }'),
    ).toContain('workflow.error.answerActionNotForTrigger');
    expect(errorsOf(decide('    decision: approve'), ON_QUESTION)).toContain(
      'workflow.error.answerActionNotForTrigger',
    );
  });

  it('refuses two answers on the same path — S-45', () => {
    const twice =
      'steps:\n  first: { action: question.answer, answers: { Packages: pnpm } }\n  second: { action: question.answer, answers: { Packages: npm } }';

    expect(errorsOf(twice, ON_QUESTION)).toEqual(['workflow.error.answerTwice']);
  });

  it('accepts two answers on paths that never meet', () => {
    const branches =
      'steps:\n  route:\n    action: notify\n    message: m\n    next:\n      - when: { trigger.requestId: { equals: x } }\n        goto: a\n      - goto: b\n  a: { action: question.answer, answers: { Packages: pnpm }, next: end }\n  b: { action: question.answer, answers: { Packages: npm } }';

    expect(errorsOf(branches, ON_QUESTION)).toEqual([]);
  });

  it('refuses a plan that would go on in Permitir tudo, with why — S-46', () => {
    expect(errorsOf(decide('    decision: approve\n    thenMode: allowAll'), ON_PLAN)).toContain(
      'workflow.error.thenModeNotAllowed',
    );
    expect(errorsOf(decide('    decision: approve\n    thenMode: acceptEdits'), ON_PLAN)).toEqual(
      [],
    );
  });

  it('warns of an engine with no questions, and refuses a responder with no structured output — S-47', () => {
    const bare = 'engine: bare\ntrigger: { on: session.questionAsked }';

    expect(warningsOf(answer('    answers: { Packages: pnpm }'), bare)).toContain(
      'workflow.warning.capabilityMissing',
    );
    expect(errorsOf(answer('    answers: { Packages: pnpm }'), bare)).toEqual([]);
    expect(errorsOf(answer('    responder: { prompt: architect }'), bare)).toContain(
      'workflow.error.responderNeedsStructuredOutput',
    );
    expect(
      errorsOf(answer('    responder: { prompt: architect, engine: bare }'), ON_QUESTION),
    ).toContain('workflow.error.responderNeedsStructuredOutput');
  });

  it('warns that a persistent responder starts over on an engine that cannot resume — S-75', () => {
    const noResume = snapshot({
      engines: new Map([['claude', { ...ALL_CAPABILITIES, resume: false }]]),
    });

    expect(
      warningsOf(answer('    responder: { prompt: architect }'), ON_QUESTION, noResume),
    ).toContain('workflow.warning.responderNotPersistent');
    expect(
      warningsOf(
        answer('    responder: { prompt: architect, lifetime: perRequest }'),
        ON_QUESTION,
        noResume,
      ),
    ).not.toContain('workflow.warning.responderNotPersistent');
    expect(warningsOf(answer('    responder: { prompt: architect }'), ON_QUESTION)).toEqual([]);
  });

  it('takes `respondWithin` up to 10 minutes, and not one second more — S-48', () => {
    expect(
      errorsOf(answer('    answers: { Packages: pnpm }\n    respondWithin: 10m'), ON_QUESTION),
    ).toEqual([]);
    expect(
      errorsOf(answer('    answers: { Packages: pnpm }\n    respondWithin: 10m1s'), ON_QUESTION),
    ).toEqual(['workflow.error.respondWithinTooLong']);
  });

  it('takes a free answer up to its bound, and not one character more — S-49', () => {
    const other = (length: number) =>
      answer(`    answers: { Packages: { other: "${'o'.repeat(length)}" } }`);

    expect(errorsOf(other(2_000), ON_QUESTION)).toEqual([]);
    expect(errorsOf(other(2_001), ON_QUESTION)).toEqual(['workflow.error.answerInvalid']);
  });

  it.each([
    ['an empty label', '{ Packages: "" }'],
    ['an empty list', '{ Packages: [] }'],
    ['five labels', '{ Checks: [a, b, c, d, e] }'],
    ['a shape of its own', '{ Packages: { pick: pnpm } }'],
    ['an empty free answer', '{ Packages: { other: "  " } }'],
    ['a label past its bound', `{ Packages: "${'l'.repeat(201)}" }`],
  ])('refuses %s', (_case, answers) => {
    expect(errorsOf(answer(`    answers: ${answers}`), ON_QUESTION)).toEqual([
      'workflow.error.answerInvalid',
    ]);
  });

  it('refuses more questions than a request may ask, and none at all', () => {
    expect(errorsOf(answer('    answers: { a: x, b: x, c: x, d: x, e: x }'), ON_QUESTION)).toEqual([
      'workflow.error.answersCount',
    ]);
    expect(errorsOf(answer('    answers: {}'), ON_QUESTION)).toEqual([
      'workflow.error.answersCount',
    ]);
  });

  it('answers within 3 minutes when the step says nothing, never past 10', () => {
    const stepOf = (fields: string) =>
      definitionOf(workflowText(answer(fields), ON_QUESTION)).definition.steps.get('answer');

    expect(respondWithinOf(stepOf('    answers: { Packages: pnpm }')!)).toBe(180_000);
    expect(
      respondWithinOf(stepOf('    answers: { Packages: pnpm }\n    respondWithin: 45s')!),
    ).toBe(45_000);
    expect(respondWithinOf(stepOf('    answers: { Packages: pnpm }\n    respondWithin: 1h')!)).toBe(
      600_000,
    );
  });

  it('refuses a line of the profile given to an agent on an engine with no structured output — S-100', () => {
    const bare = (autonomy: string) =>
      `engine: bare\nautonomy: ${autonomy}\ntrigger: { on: manual }`;
    const notice = 'steps:\n  tell: { action: notify, message: m }';

    expect(errorsOf(notice, bare('{ profile: supervised, questions: responder }'))).toEqual([
      'workflow.error.profileNeedsStructuredOutput',
    ]);
    expect(errorsOf(notice, bare('{ profile: balanced, plans: human }'))).toEqual([]);
    expect(errorsOf(notice, bare('balanced'))).toEqual([]);
    expect(
      errorsOf(
        notice,
        'autonomy: { profile: supervised, plans: reviewer }\ntrigger: { on: manual }',
      ),
    ).toEqual([]);
  });
});
