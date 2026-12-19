import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';

import { answeredWith, cooldownLabel } from '@/shared/lib/cooldown';
import { createI18n } from '@/shared/i18n';

const KEYS = {
  sending: 'mail.settings.testSending',
  wait: 'mail.settings.testWait',
  ready: 'mail.settings.testSend',
};

describe('an action the server rations — plan 17, plan 37', () => {
  it('holds the next one for the seconds the answer spent, and not at all for none', () => {
    expect(answeredWith('sent', 30, 1_000)).toEqual({
      sending: false,
      outcome: 'sent',
      readyAt: 31_000,
      wait: 30,
    });
    expect(answeredWith('refused', 0, 1_000)).toEqual({
      sending: false,
      outcome: 'refused',
      readyAt: null,
      wait: 0,
    });
  });

  it('says sending, the wait, or what the button does', () => {
    const t = createI18n('en').t as TFunction;
    expect(cooldownLabel(t, KEYS, true, 10)).toBe(t('mail.settings.testSending'));
    expect(cooldownLabel(t, KEYS, false, 10)).toBe(t('mail.settings.testWait', { seconds: 10 }));
    expect(cooldownLabel(t, KEYS, false, 0)).toBe(t('mail.settings.testSend'));
  });
});
