import { describe, expect, it } from 'vitest';

import { settingErrorText } from '@/features/installation-settings/lib/setting-error';
import { createI18n } from '@/shared/i18n';
import { refusal } from '../../../../support/installation-settings';

const t = createI18n('en').t;
const pt = createI18n('pt-BR').t;

const invalid = (params: Record<string, unknown>) =>
  refusal('INSTALLATION_SETTING_INVALID', 'installationSettings.error.invalid', params);

describe('why a value was refused, in words — S-92', () => {
  it('says the format', () => {
    expect(settingErrorText(invalid({ rule: 'format' }), t)).toBe(
      t('installationSettings.rule.format'),
    );
  });

  it('says the lowest value accepted', () => {
    expect(settingErrorText(invalid({ rule: 'min', min: 1 }), t)).toBe(
      'The lowest value accepted is 1.',
    );
  });

  it('says the highest value accepted, in the language on screen', () => {
    const text = settingErrorText(invalid({ rule: 'max', max: '50' }), pt);
    expect(text).toBe(pt('installationSettings.rule.max', { max: '50' }));
    expect(text).toContain('50');
  });

  it('says to choose one of the list', () => {
    expect(settingErrorText(invalid({ rule: 'option' }), t)).toBe(
      t('installationSettings.rule.option'),
    );
  });

  it('names the other variable a relation would break', () => {
    expect(
      settingErrorText(
        invalid({ rule: 'relation', related: 'RC_PERMISSION_RULE_MAX_LIFETIME_MS' }),
        t,
      ),
    ).toBe('With this value, RC_PERMISSION_RULE_MAX_LIFETIME_MS would no longer be valid.');
  });

  it('writes a missing bound as nothing rather than "undefined"', () => {
    expect(settingErrorText(invalid({ rule: 'min' }), t)).not.toContain('undefined');
  });

  it('falls back to the message of an unknown rule', () => {
    expect(settingErrorText(invalid({ rule: 'shape' }), t)).toBe(
      t('installationSettings.error.invalid'),
    );
    expect(settingErrorText(invalid({}), t)).toBe(t('installationSettings.error.invalid'));
  });

  it.each([
    ['INSTALLATION_SETTING_CHANGED', 'installationSettings.error.changed'],
    ['SERVICE_UNAVAILABLE', 'installationSettings.error.trailUnavailable'],
    ['FORBIDDEN', 'installationSettings.error.operatorRequired'],
  ])('says the message of %s, whatever rule its params name', (code, key) => {
    expect(settingErrorText(refusal(code, key, { rule: 'min', min: 1 }), t)).toBe(t(key));
  });
});
