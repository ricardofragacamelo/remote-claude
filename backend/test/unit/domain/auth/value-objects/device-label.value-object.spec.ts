import { describe, expect, it } from 'vitest';

import { DEVICE_LABEL_MAX_LENGTH, DeviceLabel, InvalidDeviceLabelError } from '@domain/auth';

/** The owner's label for a device — plan 17, D-03, S-34. */
describe('DeviceLabel', () => {
  it('is trimmed', () => {
    expect(DeviceLabel.create('  Work phone \t').value).toBe('Work phone');
  });

  // S-34: 60 passes, 61 does not — counted in characters, not in UTF-16 units.
  it('takes up to sixty characters, counted as a person counts them', () => {
    expect(DeviceLabel.create('a'.repeat(DEVICE_LABEL_MAX_LENGTH)).value).toHaveLength(60);
    expect(DeviceLabel.create('📱'.repeat(DEVICE_LABEL_MAX_LENGTH)).value).toBe('📱'.repeat(60));
    expect(() => DeviceLabel.create('a'.repeat(DEVICE_LABEL_MAX_LENGTH + 1))).toThrow(
      expect.objectContaining({ violation: 'tooLong' }) as Error,
    );
  });

  it.each([
    ['empty', ''],
    ['empty', '   '],
    ['controlCharacter', 'Work\nphone'],
    ['controlCharacter', 'Work\u0000phone'],
    ['controlCharacter', 'Work\u009bphone'],
  ])('refuses as %s: %j', (violation, raw) => {
    expect(() => DeviceLabel.create(raw)).toThrow(InvalidDeviceLabelError);
    expect(() => DeviceLabel.create(raw)).toThrow(expect.objectContaining({ violation }) as Error);
  });

  it('is a bad input, with the field and the rule in details — never a sentence', () => {
    const error = new InvalidDeviceLabelError('tooLong');

    expect(error).toMatchObject({
      code: 'INVALID_INPUT',
      messageKey: 'common.error.invalidInput',
      details: [{ field: 'label', rule: 'tooLong' }],
    });
  });
});
