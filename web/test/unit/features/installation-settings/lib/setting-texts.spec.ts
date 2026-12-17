import { describe, expect, it, vi } from 'vitest';

import {
  groupTexts,
  settingText,
  settingTexts,
} from '@/features/installation-settings/lib/setting-texts';
import type { EngineTextLookup } from '@/features/installation-settings/lib/setting-texts';
import type { SettingTextField } from '@/features/installation-settings/store/engine-setting-texts';
import { createI18n } from '@/shared/i18n';

const t = createI18n('en').t;
const pt = createI18n('pt-BR').t;

/** An engine of a test's own, whose texts say where they came from. */
const engineText = vi.fn((field: SettingTextField, id: string) => `acme ${field} ${id}`);
const lookup: EngineTextLookup = (engine) => (engine === 'acme' ? engineText : undefined);

describe('the texts of a variable — ADR-033', () => {
  it('reads a core variable from envVars, in the language on screen — S-83', () => {
    expect(settingTexts({ id: 'sessionMaxConcurrent', engine: null }, t, lookup)).toEqual({
      name: t('envVars.name.sessionMaxConcurrent'),
      help: t('envVars.help.sessionMaxConcurrent'),
      impact: t('envVars.impact.sessionMaxConcurrent'),
    });
    expect(settingText('name', { id: 'sessionMaxConcurrent', engine: null }, pt, lookup)).toBe(
      'Máximo de sessões simultâneas',
    );
    expect(engineText).not.toHaveBeenCalled();
  });

  it('asks the engine that owns a variable for its texts', () => {
    expect(settingTexts({ id: 'model', engine: 'acme' }, t, lookup)).toEqual({
      name: 'acme name model',
      help: 'acme help model',
      impact: 'acme impact model',
    });
  });

  it('falls back to the core when the engine registered no texts', () => {
    expect(settingText('help', { id: 'logLevel', engine: 'other' }, t, lookup)).toBe(
      t('envVars.help.logLevel'),
    );
  });
});

describe('the texts of a group — S-84, S-140', () => {
  it('reads a core group from envVars, with no impact', () => {
    expect(groupTexts({ id: 'sessions', engine: null }, t, lookup)).toEqual({
      name: t('envVars.group.sessions'),
      help: t('envVars.groupHelp.sessions'),
      impact: '',
    });
  });

  it('asks the engine for one of its own groups', () => {
    expect(groupTexts({ id: 'cli', engine: 'acme' }, t, lookup)).toEqual({
      name: 'acme group cli',
      help: 'acme groupHelp cli',
      impact: '',
    });
  });
});
