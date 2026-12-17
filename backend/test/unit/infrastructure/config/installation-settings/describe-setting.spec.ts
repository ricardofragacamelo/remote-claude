import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { environmentSchema } from '@infra/config/environment';
import { describeSetting } from '@infra/config/installation-settings/describe-setting';

const TEXT = { kind: 'text', min: null, max: null, options: [], codeDefault: null };

describe('the shape of a variable, read from its schema — S-08', () => {
  it('is free text when no schema of the backend reads it', () => {
    expect(describeSetting(undefined)).toEqual(TEXT);
  });

  it('is free text for a string', () => {
    expect(describeSetting(z.string().min(1))).toEqual(TEXT);
  });

  it('is a number with the bounds of its schema', () => {
    expect(describeSetting(z.coerce.number().int().min(1).max(100))).toEqual({
      ...TEXT,
      kind: 'number',
      min: 1,
      max: 100,
    });
  });

  it('shows no bound where the schema has none, the safe integers included', () => {
    expect(describeSetting(z.coerce.number().int())).toMatchObject({
      kind: 'number',
      min: null,
      max: null,
    });
    expect(describeSetting(z.number())).toMatchObject({ kind: 'number', min: null, max: null });
  });

  it('keeps an exclusive floor of a positive number as its bound', () => {
    expect(describeSetting(z.coerce.number().positive().max(1))).toMatchObject({
      kind: 'number',
      min: 0,
      max: 1,
    });
  });

  it('is one of a list for an enum', () => {
    expect(describeSetting(z.enum(['trace', 'info']))).toEqual({
      ...TEXT,
      kind: 'option',
      options: ['trace', 'info'],
    });
  });

  it('carries the default of the code, as text, over what it wraps', () => {
    expect(describeSetting(z.coerce.number().min(1).max(9).default(5))).toEqual({
      kind: 'number',
      min: 1,
      max: 9,
      options: [],
      codeDefault: '5',
    });
  });

  it('reads through optional and nullable', () => {
    expect(describeSetting(z.enum(['a', 'b']).optional())).toMatchObject({
      kind: 'option',
      options: ['a', 'b'],
    });
    expect(describeSetting(z.number().max(3).nullable())).toMatchObject({ kind: 'number', max: 3 });
  });

  it('describes a pipe by its input', () => {
    expect(
      describeSetting(
        z
          .string()
          .default('30m')
          .transform((value) => value.length),
      ),
    ).toEqual({
      ...TEXT,
      codeDefault: '30m',
    });
  });

  it('describes a preprocessed value by what it is turned into', () => {
    const schema = z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.coerce.number().min(2).max(8),
    );

    expect(describeSetting(schema)).toMatchObject({ kind: 'number', min: 2, max: 8 });
  });

  it('is a number that also takes its words for a union with a literal — off', () => {
    const schema = z.union([z.literal('off'), z.coerce.number().int().min(1000)]);

    expect(describeSetting(schema)).toEqual({
      ...TEXT,
      kind: 'number',
      min: 1000,
      options: ['off'],
    });
  });

  it('is one of a list for a union of literals only', () => {
    expect(describeSetting(z.union([z.literal('on'), z.literal('off')]))).toEqual({
      ...TEXT,
      kind: 'option',
      options: ['on', 'off'],
    });
  });

  it('is free text for a union with no literal and no number', () => {
    expect(describeSetting(z.union([z.string().email(), z.string().url()]))).toEqual(TEXT);
  });

  it('is text with the word for a literal beside a string — RC_PID_FILE', () => {
    expect(describeSetting(environmentSchema.shape.RC_PID_FILE)).toEqual({
      ...TEXT,
      kind: 'option',
      options: ['off'],
    });
  });

  it('matches the schema of the boot for the variables the screen asks a number of', () => {
    expect(describeSetting(environmentSchema.shape.RC_SESSION_MAX_CONCURRENT)).toMatchObject({
      kind: 'number',
      min: 1,
      max: 100,
    });
    expect(describeSetting(environmentSchema.shape.RC_SESSION_IDLE_TTL_MS)).toMatchObject({
      kind: 'number',
      options: ['off'],
    });
    expect(describeSetting(environmentSchema.shape.LOG_LEVEL)).toMatchObject({
      kind: 'option',
      options: ['trace', 'debug', 'info', 'warn', 'error', 'fatal'],
    });
  });
});
