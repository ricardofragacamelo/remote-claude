import { describe, expect, it } from 'vitest';

import { jsonSchemaOf, outputMismatch, outputTypeOf } from '@domain/workflow';

const DIALECT = {
  verdict: { type: 'enum', enum: ['ok', 'bad'], description: 'what it found' },
  score: { type: 'number' },
  passed: { type: 'boolean' },
  summary: { type: 'text', optional: true },
  files: { type: 'list', of: 'text' },
  issues: { type: 'list', of: { type: 'object', fields: { line: { type: 'number' } } } },
  meta: { type: 'object', fields: { author: { type: 'text' } } },
};

describe('the short dialect of structured output — plan 32, B-25', () => {
  it('becomes the JSON Schema the engine answers against — S-123', () => {
    expect(jsonSchemaOf(DIALECT)).toEqual({
      type: 'object',
      properties: {
        verdict: { type: 'string', enum: ['ok', 'bad'], description: 'what it found' },
        score: { type: 'number' },
        passed: { type: 'boolean' },
        summary: { type: 'string' },
        files: { type: 'array', items: { type: 'string' } },
        issues: {
          type: 'array',
          items: {
            type: 'object',
            properties: { line: { type: 'number' } },
            required: ['line'],
            additionalProperties: false,
          },
        },
        meta: {
          type: 'object',
          properties: { author: { type: 'string' } },
          required: ['author'],
          additionalProperties: false,
        },
      },
      required: ['verdict', 'score', 'passed', 'files', 'issues', 'meta'],
      additionalProperties: false,
    });
  });

  it('reads the type a field implies when it does not write one', () => {
    expect(outputTypeOf({ enum: ['a'] })).toBe('enum');
    expect(outputTypeOf({ fields: {} })).toBe('object');
    expect(outputTypeOf({ of: 'number' })).toBe('list');
    expect(outputTypeOf({})).toBe('text');
    expect(outputTypeOf({ type: 'nonsense' })).toBe('text');
    expect(jsonSchemaOf({ odd: 'not a field' as unknown as object })).toMatchObject({
      properties: { odd: { type: 'string' } },
    });
  });
});

describe('the output, checked again on this side — plan 32, S-125', () => {
  const GOOD = {
    verdict: 'ok',
    score: 3,
    passed: true,
    files: ['a.ts'],
    issues: [{ line: 4 }],
    meta: { author: 'x' },
  };

  it('holds when every field is what the dialect says', () => {
    expect(outputMismatch(DIALECT, GOOD)).toBeNull();
    expect(outputMismatch(DIALECT, { ...GOOD, summary: 'fine' })).toBeNull();
  });

  it('names the first field that broke it, and what it should have been', () => {
    expect(outputMismatch(DIALECT, null)).toEqual({ field: '$', expected: 'object' });
    expect(outputMismatch(DIALECT, [])).toEqual({ field: '$', expected: 'object' });
    expect(outputMismatch(DIALECT, { ...GOOD, verdict: 'maybe' })).toEqual({
      field: 'verdict',
      expected: 'enum',
    });
    expect(outputMismatch(DIALECT, { ...GOOD, score: Number.NaN })).toEqual({
      field: 'score',
      expected: 'number',
    });
    expect(outputMismatch(DIALECT, { ...GOOD, passed: 'yes' })).toEqual({
      field: 'passed',
      expected: 'boolean',
    });
    expect(outputMismatch(DIALECT, { ...GOOD, summary: 3 })).toEqual({
      field: 'summary',
      expected: 'text',
    });
    expect(outputMismatch(DIALECT, { ...GOOD, files: 'a.ts' })).toEqual({
      field: 'files',
      expected: 'list',
    });
    expect(outputMismatch(DIALECT, { ...GOOD, files: ['a', 2] })).toEqual({
      field: 'files[1]',
      expected: 'text',
    });
    expect(outputMismatch(DIALECT, { ...GOOD, issues: [{ line: 'x' }] })).toEqual({
      field: 'issues[0].line',
      expected: 'number',
    });
    expect(outputMismatch(DIALECT, { ...GOOD, meta: 'x' })).toEqual({
      field: 'meta',
      expected: 'object',
    });
    const missing = Object.fromEntries(Object.entries(GOOD).filter(([key]) => key !== 'score'));
    expect(outputMismatch(DIALECT, missing)).toEqual({ field: 'score', expected: 'present' });
    expect(outputMismatch(DIALECT, { ...GOOD, extra: 1 })).toEqual({
      field: 'extra',
      expected: 'absent',
    });
  });
});
