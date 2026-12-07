import { describe, expect, it } from 'vitest';

import { DURATION_MAX_MS, fieldNames, parseDuration, parsePath, valuesAt } from '@domain/workflow';

describe('a readable duration — plan 32, S-10', () => {
  it('reads seconds, minutes, hours, days and their sums', () => {
    expect(parseDuration('30s')).toBe(30_000);
    expect(parseDuration('5m')).toBe(300_000);
    expect(parseDuration('2h')).toBe(7_200_000);
    expect(parseDuration('1h30m')).toBe(5_400_000);
    expect(parseDuration('30d')).toBe(30 * 86_400_000);
  });

  it('refuses zero, a sign, an unknown unit, nothing, and more than a year', () => {
    for (const text of ['0s', '-5m', '5x', '', '999999h', 'm5']) {
      expect(parseDuration(text)).toBeNull();
    }
    expect(parseDuration('365d')).toBe(DURATION_MAX_MS);
  });
});

describe('the paths templates and conditions read', () => {
  it('splits a path into fields, indexes and every element', () => {
    expect(parsePath('steps.send-back.output.issues[0]')).toEqual([
      { kind: 'field', name: 'steps' },
      { kind: 'field', name: 'send-back' },
      { kind: 'field', name: 'output' },
      { kind: 'field', name: 'issues' },
      { kind: 'index', index: 0 },
    ]);
    expect(fieldNames(parsePath('questions[*].header') ?? [])).toEqual(['questions', 'header']);
  });

  it('refuses what is not a path', () => {
    for (const text of ['', 'a..b', '1a', 'a b', 'a[x]', 'a.']) {
      expect(parsePath(text)).toBeNull();
    }
  });

  it('reads one value, none when it is missing, several through [*]', () => {
    const scope = {
      questions: [{ header: 'Pacotes' }, { header: 'Banco' }],
      steps: { a: { output: { n: 0, none: null } } },
    };

    expect(valuesAt(scope, parsePath('steps.a.output.n') ?? [])).toEqual([0]);
    expect(valuesAt(scope, parsePath('steps.a.output.none') ?? [])).toEqual([null]);
    expect(valuesAt(scope, parsePath('steps.b.output') ?? [])).toEqual([]);
    expect(valuesAt(scope, parsePath('questions[*].header') ?? [])).toEqual(['Pacotes', 'Banco']);
    expect(valuesAt(scope, parsePath('questions[1].header') ?? [])).toEqual(['Banco']);
    expect(valuesAt(scope, parsePath('questions[5].header') ?? [])).toEqual([]);
    expect(valuesAt(scope, parsePath('steps[0]') ?? [])).toEqual([]);
    expect(valuesAt(scope, parsePath('questions.header') ?? [])).toEqual([]);
    expect(valuesAt('text', parsePath('a') ?? [])).toEqual([]);
  });
});
