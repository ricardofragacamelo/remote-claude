import { describe, expect, it } from 'vitest';

import { comparisonsOf, evaluateCondition } from '@domain/workflow';
import type { Condition } from '@domain/workflow';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';

const matcher = new Re2PatternMatcher();
const scope = {
  steps: {
    check: { output: { passed: true, verdict: 'approved', exitCode: 1, tags: ['ui', 'api'] } },
  },
  trigger: {
    reason: 'completed',
    turn: { costUsd: 1.2 },
    lastMessage: 'implementação concluída',
    empty: '',
  },
  questions: [{ header: 'Pacotes' }, { header: 'Banco' }],
};

function holds(condition: Condition): boolean {
  return evaluateCondition(condition, scope, matcher).value;
}

describe('conditions — plan 32, B-08', () => {
  it('answers each operator both ways — S-24', () => {
    const cases: [Condition, Condition][] = [
      [
        { 'steps.check.output.verdict': { equals: 'approved' } },
        { 'steps.check.output.verdict': { equals: 'no' } },
      ],
      [
        { 'trigger.reason': { notEquals: 'idle' } },
        { 'trigger.reason': { notEquals: 'completed' } },
      ],
      [{ 'trigger.reason': { in: ['completed', 'idle'] } }, { 'trigger.reason': { in: ['idle'] } }],
      [
        { 'trigger.lastMessage': { contains: 'concluída' } },
        { 'trigger.lastMessage': { contains: 'erro' } },
      ],
      [
        { 'steps.check.output.tags': { contains: 'ui' } },
        { 'steps.check.output.tags': { contains: 'db' } },
      ],
      [
        { 'trigger.lastMessage': { startsWith: 'implementação' } },
        { 'trigger.lastMessage': { startsWith: 'x' } },
      ],
      [{ 'trigger.reason': { exists: true } }, { 'trigger.nothing': { exists: true } }],
      [{ 'trigger.nothing': { exists: false } }, { 'trigger.reason': { exists: false } }],
      [{ 'trigger.empty': { isEmpty: true } }, { 'trigger.reason': { isEmpty: true } }],
      [{ 'trigger.turn.costUsd': { lessThan: 1.5 } }, { 'trigger.turn.costUsd': { lessThan: 1 } }],
      [
        { 'steps.check.output.exitCode': { greaterThan: 0 } },
        { 'steps.check.output.exitCode': { greaterThan: 1 } },
      ],
      [
        { 'trigger.lastMessage': { matches: '^impl.*da$' } },
        { 'trigger.lastMessage': { matches: '^fix' } },
      ],
    ];

    for (const [yes, no] of cases) {
      expect(holds(yes), JSON.stringify(yes)).toBe(true);
      expect(holds(no), JSON.stringify(no)).toBe(false);
    }
  });

  it('reads isEmpty of a missing path, of an empty list and of an empty map as empty', () => {
    expect(holds({ 'trigger.nothing': { isEmpty: true } })).toBe(true);
    expect(evaluateCondition({ a: { isEmpty: true } }, { a: [] }, matcher).value).toBe(true);
    expect(evaluateCondition({ a: { isEmpty: true } }, { a: {} }, matcher).value).toBe(true);
    expect(evaluateCondition({ a: { isEmpty: false } }, { a: { b: 1 } }, matcher).value).toBe(true);
  });

  it('nests all, any and not as the truth table says — S-25', () => {
    const condition: Condition = {
      any: [
        { 'steps.check.output.passed': { equals: false } },
        {
          all: [
            { 'trigger.reason': { in: ['completed', 'idleTimeout'] } },
            { 'trigger.turn.costUsd': { lessThan: 1.5 } },
            { not: { 'trigger.lastMessage': { contains: 'erro' } } },
          ],
        },
      ],
    };

    expect(holds(condition)).toBe(true);
    expect(
      holds({
        all: [{ 'trigger.reason': { equals: 'completed' } }, { 'trigger.reason': { equals: 'x' } }],
      }),
    ).toBe(false);
    expect(holds({ not: { 'trigger.reason': { equals: 'completed' } } })).toBe(false);
  });

  it('takes several entries of one map as all of them', () => {
    expect(
      holds({
        'trigger.reason': { equals: 'completed' },
        'steps.check.output.passed': { equals: true },
      }),
    ).toBe(true);
    expect(
      holds({
        'trigger.reason': { equals: 'completed' },
        'steps.check.output.passed': { equals: false },
      }),
    ).toBe(false);
  });

  it('answers through [*] when any element holds', () => {
    expect(holds({ 'questions[*].header': { equals: 'Pacotes' } })).toBe(true);
    expect(holds({ 'questions[*].header': { equals: 'Outro' } })).toBe(false);
  });

  it('is false, with a note, on a missing path or types that do not compare — never an exception — S-28', () => {
    const missing = evaluateCondition({ 'trigger.nada': { equals: 'x' } }, scope, matcher);
    const mismatch = evaluateCondition({ 'trigger.reason': { lessThan: 3 } }, scope, matcher);
    const notText = evaluateCondition(
      { 'trigger.turn.costUsd': { startsWith: '1' } },
      scope,
      matcher,
    );
    const unknownPath = evaluateCondition({ 'a..b': { equals: 1 } }, scope, matcher);

    expect(missing).toEqual({
      value: false,
      notes: [{ path: 'trigger.nada', operator: 'equals', reason: 'missing' }],
    });
    expect(mismatch).toEqual({
      value: false,
      notes: [{ path: 'trigger.reason', operator: 'lessThan', reason: 'typeMismatch' }],
    });
    expect(notText.value).toBe(false);
    expect(notText.notes[0]?.reason).toBe('typeMismatch');
    expect(unknownPath.value).toBe(false);
    expect(
      evaluateCondition(
        { 'trigger.reason': { contains: 'x' } },
        { trigger: { reason: 3 } },
        matcher,
      ).notes[0]?.reason,
    ).toBe('typeMismatch');
    expect(
      evaluateCondition({ 'trigger.reason': { matches: 'x' } }, { trigger: { reason: 3 } }, matcher)
        .value,
    ).toBe(false);
    expect(
      evaluateCondition({ 'trigger.reason': {} }, { trigger: { reason: 3 } }, matcher).value,
    ).toBe(false);
  });

  it('lists every comparison, however deep, for the validation', () => {
    expect(
      comparisonsOf({
        any: [{ 'steps.a.output.x': { matches: '^a' } }, { not: { 'trigger.y': { equals: 1 } } }],
        all: [{ 'bad path!': { equals: 1 } }],
        'inputs.z': 'not an operator',
      }),
    ).toEqual([
      {
        path: 'steps.a.output.x',
        names: ['steps', 'a', 'output', 'x'],
        operator: 'matches',
        operand: '^a',
      },
      { path: 'trigger.y', names: ['trigger', 'y'], operator: 'equals', operand: 1 },
      { path: 'bad path!', names: null, operator: 'equals', operand: 1 },
      { path: 'inputs.z', names: ['inputs', 'z'], operator: '', operand: undefined },
    ]);
  });
});

describe('matches, with the semantics of RE2 — D-06', () => {
  it('refuses a backreference and a lookaround — S-27', () => {
    expect(matcher.accepts('^fix(\\(.+\\))?:')).toBe(true);
    expect(matcher.accepts('(a)\\1')).toBe(false);
    expect(matcher.accepts('(?=x)')).toBe(false);
    expect(matcher.test('(?=x)', 'x')).toBe(false);
  });

  it('runs a pattern catastrophic for backtracking in linear time — S-236', () => {
    const started = performance.now();

    expect(matcher.test('(a+)+$', `${'a'.repeat(100_000)}!`)).toBe(false);
    expect(performance.now() - started).toBeLessThan(500);
  });
});
