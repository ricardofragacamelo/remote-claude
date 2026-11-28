import { describe, expect, it } from 'vitest';

import { checkLabel, labelMessageOf } from '@/features/devices/lib/device-label';
import { AppError } from '@/shared/api/errors';

describe('checkLabel — plan 17, B-21, S-101', () => {
  it('trims, and takes 1 to 60 characters', () => {
    expect(checkLabel('  Work phone ')).toEqual({ ok: true, label: 'Work phone' });
    expect(checkLabel('a')).toEqual({ ok: true, label: 'a' });
    expect(checkLabel('x'.repeat(60))).toEqual({ ok: true, label: 'x'.repeat(60) });
  });

  it('refuses a blank one, a long one and one with a control character', () => {
    expect(checkLabel('   ')).toEqual({ ok: false, problem: 'empty' });
    expect(checkLabel('x'.repeat(61))).toEqual({ ok: false, problem: 'tooLong' });
    expect(checkLabel('Work\nphone')).toEqual({ ok: false, problem: 'controlCharacter' });
    expect(checkLabel('Work\u0085phone')).toEqual({ ok: false, problem: 'controlCharacter' });
  });

  it('counts code points, as the server does — sixty emoji are sixty characters', () => {
    expect(checkLabel('📱'.repeat(60))).toEqual({ ok: true, label: '📱'.repeat(60) });
    expect(checkLabel('📱'.repeat(61))).toEqual({ ok: false, problem: 'tooLong' });
  });
});

describe('labelMessageOf', () => {
  const refusal = (rule: string | null, messageKey = 'common.error.invalidInput'): AppError =>
    new AppError(
      'INVALID_INPUT',
      messageKey,
      't',
      { a: 1 },
      rule === null ? [] : [{ field: 'label', rule }],
    );

  it('says the rule the draft broke first, and nothing with nothing wrong', () => {
    expect(labelMessageOf('tooLong', refusal('empty'))).toEqual({ key: 'devices.rename.tooLong' });
    expect(labelMessageOf(null, null)).toBeNull();
  });

  it('says the server’s refusal by the rule it named, else by its own message', () => {
    expect(labelMessageOf(null, refusal('controlCharacter'))).toEqual({
      key: 'devices.rename.controlCharacter',
    });
    expect(labelMessageOf(null, refusal('other'))).toEqual({
      key: 'common.error.invalidInput',
      params: { a: 1 },
    });
    expect(labelMessageOf(null, refusal(null, 'common.error.forbidden'))).toEqual({
      key: 'common.error.forbidden',
      params: { a: 1 },
    });
  });
});
