import { describe, expect, it } from 'vitest';

import {
  chosenValueOf,
  NOTHING_STORED,
  shadowOf,
  sourceOf,
  stateOf,
} from '@domain/installation-settings';
import type { SettingFacts } from '@domain/installation-settings';
import {
  aSettingDefinition,
  aStoredSetting,
} from '../../../../support/builders/installation-setting.builder';

/** What is known of a variable with nothing anywhere but what the test puts. */
function factsOf(overrides: Partial<SettingFacts> = {}): SettingFacts {
  return {
    definition: aSettingDefinition(),
    commandLine: undefined,
    environment: undefined,
    stored: null,
    tableIgnored: false,
    inEffect: undefined,
    rejectedAtBoot: null,
    ...overrides,
  };
}

describe('the state of a variable on the screen (ADR-033)', () => {
  describe('where the value in force comes from — S-21', () => {
    it.each([
      [
        'commandLine',
        { commandLine: '7', stored: aStoredSetting({ value: '30' }), environment: '60' },
        '7',
      ],
      ['database', { stored: aStoredSetting({ value: '30' }), environment: '60' }, '30'],
      ['environment', { environment: '60' }, '60'],
      ['default', {}, undefined],
    ] as const)('is %s', (source, facts, chosen) => {
      expect(sourceOf(factsOf(facts))).toBe(source);
      expect(chosenValueOf(factsOf(facts))).toBe(chosen);
    });

    it('takes a stored "" for a value, not for its absence, over a 48h of the environment — S-11', () => {
      const facts = factsOf({ stored: aStoredSetting({ value: '' }), environment: '48h' });

      expect(sourceOf(facts)).toBe('database');
      expect(chosenValueOf(facts)).toBe('');
    });

    it('takes the command line over the table and the environment — S-125', () => {
      const state = stateOf(
        factsOf({
          commandLine: '7',
          environment: '60',
          stored: aStoredSetting({ value: '30' }),
          inEffect: '7',
        }),
      );

      expect(state).toMatchObject({
        source: 'commandLine',
        commandLineValue: '7',
        storedValue: '30',
        environmentValue: '60',
        effectiveValue: '7',
        shadowedBy: 'commandLine',
      });
    });

    it('takes an empty command line for a value — S-127', () => {
      expect(sourceOf(factsOf({ commandLine: '', environment: '48h' }))).toBe('commandLine');
      expect(chosenValueOf(factsOf({ commandLine: '', environment: '48h' }))).toBe('');
    });

    it('leaves the table out with --env-only: the command line, else the environment — S-80, S-133', () => {
      const stored = aStoredSetting({ value: '30' });

      expect(sourceOf(factsOf({ stored, environment: '60', tableIgnored: true }))).toBe(
        'environment',
      );
      expect(sourceOf(factsOf({ stored, tableIgnored: true }))).toBe('default');
      expect(sourceOf(factsOf({ stored, commandLine: '7', tableIgnored: true }))).toBe(
        'commandLine',
      );
    });

    it('leaves a stored value refused at boot out of the precedence — S-12', () => {
      const state = stateOf(
        factsOf({
          stored: aStoredSetting({ value: '0' }),
          environment: '60',
          inEffect: '60',
          rejectedAtBoot: 'invalid',
        }),
      );

      expect(state).toMatchObject({
        source: 'environment',
        shadowedBy: null,
        pending: false,
        rejectedAtBoot: 'invalid',
        storedValue: '0',
      });
    });
  });

  describe('what keeps a stored value out of force', () => {
    it('is nothing when nothing is stored, whatever else is true', () => {
      expect(shadowOf({ stored: null, commandLine: '7', tableIgnored: true })).toBeNull();
    });

    it('is the command line before --env-only — S-132, S-133', () => {
      expect(shadowOf({ stored: aStoredSetting(), commandLine: '7', tableIgnored: true })).toBe(
        'commandLine',
      );
    });

    it('is --env-only when the command line says nothing — S-81', () => {
      expect(
        shadowOf({ stored: aStoredSetting(), commandLine: undefined, tableIgnored: true }),
      ).toBe('envOnly');
    });

    it('is nothing when the stored value is the one used', () => {
      expect(
        shadowOf({ stored: aStoredSetting(), commandLine: undefined, tableIgnored: false }),
      ).toBeNull();
    });
  });

  describe('a secret — S-22', () => {
    const secret = aSettingDefinition({
      key: 'DATABASE_URL',
      apply: 'file',
      fileReason: 'database',
      secret: true,
      kind: 'text',
    });

    it('never carries a value, and says it is set', () => {
      const state = stateOf(
        factsOf({
          definition: secret,
          commandLine: 'postgres://cli',
          environment: 'postgres://u:p@h/db',
          stored: aStoredSetting({ key: 'DATABASE_URL', value: 'postgres://stored' }),
          inEffect: 'postgres://u:p@h/db',
        }),
      );

      expect(state).toMatchObject({
        commandLineValue: null,
        environmentValue: null,
        storedValue: null,
        effectiveValue: null,
        secretSet: true,
      });
      expect(JSON.stringify(state)).not.toContain('postgres://');
    });

    it.each([
      ['empty', ''],
      ['absent', undefined],
    ])('says it is not set when the value in force is %s', (_case, inEffect) => {
      expect(stateOf(factsOf({ definition: secret, inEffect })).secretSet).toBe(false);
    });

    it('is null for whatever is not a secret', () => {
      expect(stateOf(factsOf({ inEffect: '60' })).secretSet).toBeNull();
    });
  });

  describe('waiting for the next boot', () => {
    const restart = aSettingDefinition({ key: 'OIDC_AUDIENCE', apply: 'restart', kind: 'text' });

    it('a restart stored with a new value waits, the value in use unchanged — S-23', () => {
      const state = stateOf(
        factsOf({
          definition: restart,
          environment: 'old',
          stored: aStoredSetting({ key: 'OIDC_AUDIENCE', value: 'new' }),
          inEffect: 'old',
        }),
      );

      expect(state).toMatchObject({ pending: true, storedValue: 'new', effectiveValue: 'old' });
    });

    it('a restart stored with the value already in force does not wait — S-24', () => {
      const state = stateOf(
        factsOf({
          definition: restart,
          environment: 'old',
          stored: aStoredSetting({ key: 'OIDC_AUDIENCE', value: 'old' }),
          inEffect: 'old',
        }),
      );

      expect(state.pending).toBe(false);
    });

    it('a restart restored after the boot that used it waits until the next one — S-48', () => {
      const state = stateOf(
        factsOf({
          definition: restart,
          environment: 'env',
          stored: null,
          inEffect: 'stored-before',
        }),
      );

      expect(state).toMatchObject({
        pending: true,
        source: 'environment',
        revision: NOTHING_STORED,
      });
    });

    it('a runtime never waits: it is in force at once — S-26', () => {
      const state = stateOf(
        factsOf({ stored: aStoredSetting({ value: '30' }), environment: '60', inEffect: '60' }),
      );

      expect(state.pending).toBe(false);
    });

    it.each([
      ['the command line', { commandLine: 'cli', inEffect: 'cli' }],
      ['--env-only', { tableIgnored: true, inEffect: 'old' }],
    ])('a restart kept out of force by %s does not wait — S-81, S-132', (_case, facts) => {
      const state = stateOf(
        factsOf({
          definition: restart,
          environment: 'old',
          stored: aStoredSetting({ key: 'OIDC_AUDIENCE', value: 'new' }),
          ...facts,
        }),
      );

      expect(state.pending).toBe(false);
    });
  });

  describe('the row behind the state', () => {
    it('names the revision, when and by whom it was stored — S-46', () => {
      const stored = aStoredSetting({ value: '60' });
      const state = stateOf(factsOf({ stored, environment: '60', inEffect: '60' }));

      expect(state).toMatchObject({
        source: 'database',
        revision: 'rev-1',
        updatedAt: stored.updatedAt,
        updatedBy: 'auth|42',
      });
    });

    it('keeps the stored value once the environment moves away from it — S-46', () => {
      const facts = factsOf({ stored: aStoredSetting({ value: '60' }), environment: '90' });

      expect(chosenValueOf(facts)).toBe('60');
    });

    it('with nothing anywhere is the code default, revision "0" — S-55', () => {
      expect(stateOf(factsOf())).toMatchObject({
        source: 'default',
        effectiveValue: null,
        environmentValue: null,
        storedValue: null,
        commandLineValue: null,
        shadowedBy: null,
        pending: false,
        revision: NOTHING_STORED,
        updatedAt: null,
        updatedBy: null,
      });
    });
  });
});
