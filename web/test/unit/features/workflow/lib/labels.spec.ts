import { describe, expect, it } from 'vitest';

import en from '@/shared/i18n/locales/en.json';
import ptBR from '@/shared/i18n/locales/pt-BR.json';
import {
  CONTROL_KEYS,
  keyOf,
  REMEDIATION_KEYS,
  RUN_STATUS_KEYS,
  STEP_STATUS_KEYS,
} from '@/features/workflow/lib/labels';

/** The text a dotted key names in a catalogue, or `undefined`. */
function lookup(catalogue: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[part]
          : undefined,
      catalogue,
    );
}

const TABLES = { RUN_STATUS_KEYS, STEP_STATUS_KEYS, CONTROL_KEYS, REMEDIATION_KEYS };

describe('the words of the runs', () => {
  it.each(Object.entries(TABLES))('every key of %s is in both catalogues', (_name, table) => {
    for (const key of Object.values(table)) {
      expect(typeof lookup(en, key), key).toBe('string');
      expect(typeof lookup(ptBR, key), key).toBe('string');
    }
  });

  it('reads a known value by its key, and an unknown one by the fallback', () => {
    expect(keyOf(RUN_STATUS_KEYS, 'paused', 'x')).toBe('workflow.runStatus.paused');
    expect(keyOf(STEP_STATUS_KEYS, 'skipped', 'x')).toBe('workflow.stepStatus.skipped');
    expect(keyOf(REMEDIATION_KEYS, 'castSpell', 'workflow.remediation.other')).toBe(
      'workflow.remediation.other',
    );
    expect(keyOf(CONTROL_KEYS, '', 'fallback')).toBe('fallback');
  });
});
