import { describe, expect, it } from 'vitest';

import { failureSummary, runnerOf, SUMMARY_TAIL_LINES } from '@domain/workflow';

const VITEST = [
  '\u001b[32m ✓\u001b[39m src/a.spec.ts (3 tests) 12ms',
  ' ❯ src/b.spec.ts (2 tests | 2 failed) 30ms',
  '   × adds two numbers 5ms',
  '   × subtracts 3ms',
  '',
  ' Test Files  1 failed | 1 passed (2)',
  '      Tests  2 failed | 3 passed (5)',
  '   Duration  1.2s',
  '',
].join('\n');

const JEST = [
  'FAIL src/sum.test.js',
  '  ● sum › adds',
  '    expect(received).toBe(expected)',
  'Test Suites: 1 failed, 1 total',
  'Tests:       1 failed, 2 passed, 3 total',
].join('\n');

const PYTEST = [
  'collected 3 items',
  'tests/test_a.py ..F',
  'FAILED tests/test_a.py::test_c - assert 1 == 2',
  '==================== 1 failed, 2 passed in 0.12s ====================',
].join('\r\n');

const GO = [
  '=== RUN   TestSum',
  '--- FAIL: TestSum (0.00s)',
  '    sum_test.go:9: want 3, got 4',
  'FAIL',
  'FAIL\texample.com/sum\t0.004s',
].join('\n');

describe('the summary of a failed verification — plan 34, B-12', () => {
  it('keeps the failures and the score of vitest — S-58', () => {
    expect(runnerOf(VITEST.split('\n'))).toBe('vitest');
    expect(failureSummary(VITEST)).toBe(
      [
        '× adds two numbers 5ms',
        '× subtracts 3ms',
        'Test Files  1 failed | 1 passed (2)',
        'Tests  2 failed | 3 passed (5)',
      ].join('\n'),
    );
  });

  it('reads jest, pytest and go test — S-59', () => {
    expect(failureSummary(JEST)).toBe(
      [
        'FAIL src/sum.test.js',
        '● sum › adds',
        'Test Suites: 1 failed, 1 total',
        'Tests:       1 failed, 2 passed, 3 total',
      ].join('\n'),
    );
    expect(failureSummary(PYTEST)).toBe(
      [
        'FAILED tests/test_a.py::test_c - assert 1 == 2',
        '==================== 1 failed, 2 passed in 0.12s ====================',
      ].join('\n'),
    );
    expect(failureSummary(GO)).toBe(
      ['--- FAIL: TestSum (0.00s)', 'FAIL\texample.com/sum\t0.004s'].join('\n'),
    );
  });

  it('keeps the last lines of an output nobody recognises — S-59', () => {
    const lines = Array.from({ length: 100 }, (_, index) => `line ${String(index)}`);
    const summary = failureSummary(`${lines.join('\n')}\n\n`);

    expect(runnerOf(lines)).toBeNull();
    expect(summary.split('\n')).toHaveLength(SUMMARY_TAIL_LINES);
    expect(summary.split('\n').at(-1)).toBe('line 99');
    expect(failureSummary('')).toBe('');
  });
});
