import { describe, expect, it } from 'vitest';

import type { EngineHealthExtension } from '@/features/diagnostics/lib/engine-health';
import {
  CORE_CHECKS,
  healthScreenHelp,
  helpAnchorOf,
  titleOf,
} from '@/features/diagnostics/lib/health-items';
import { healthRetryDelay, isUnreachable } from '@/features/diagnostics/lib/health-keys';
import { anItem } from '../../../../support/health';
import { createI18n } from '@/shared/i18n';

const t = createI18n('en').t;
const ptBR = createI18n('pt-BR').t;
const EXTENSION: EngineHealthExtension = {
  id: 'x.health',
  engine: 'x',
  position: 1,
  titles: { 'x.install': 'engines.claude.diagnostics.installationTitle' },
  help: (tr) => ({ id: 'x-help', heading: tr('engines.claude.diagnostics.probeTitle'), body: 'b' }),
};

describe('what each check is called, and its help — plan 18, B-29, B-31', () => {
  it('names a check of the core, an engine by its name, an extension’s by its title, and the rest by id', () => {
    expect(titleOf(t, anItem('database'), [])).toBe(t('diagnostics.checkTitle.database'));
    expect(
      titleOf(t, anItem('engine:x', { engine: { id: 'x', displayName: 'Agent X' } }), []),
    ).toBe('Agent X');
    expect(titleOf(t, anItem('x.install'), [EXTENSION])).toBe(
      t('engines.claude.diagnostics.installationTitle'),
    );
    expect(titleOf(t, anItem('mystery'), [EXTENSION])).toBe(
      t('diagnostics.checkTitle.unknown', { id: 'mystery' }),
    );
  });

  it('anchors the help of a check of the core, and of no other', () => {
    expect(helpAnchorOf(anItem('disk'))).toBe('health-disk');
    expect(helpAnchorOf(anItem('engine:x'))).toBe('health-engine');
    expect(helpAnchorOf(anItem('x.install'))).toBeNull();
  });

  it.each([
    ['en', t],
    ['pt-BR', ptBR],
  ] as const)(
    'has a part per check, the general parts and the extensions’, in %s — S-116',
    (_, tr) => {
      const parts = healthScreenHelp(tr, [EXTENSION, { id: 'y', engine: 'y', position: 2 }]);

      expect(parts.map((part) => part.id)).toEqual([
        ...Object.keys(CORE_CHECKS).map((id) => `health-${id}`),
        'health-public',
        'health-operator',
        'health-report',
        'health-browser',
        'health-doctor',
        'x-help',
      ]);
      expect(parts.every((part) => typeof part.body === 'string' && part.body !== '')).toBe(true);
    },
  );

  it('waits longer each time the backend does not answer, up to a minute — S-111', () => {
    expect([1, 2, 3, 10].map(healthRetryDelay)).toEqual([2_000, 4_000, 8_000, 60_000]);
    expect(healthRetryDelay(0)).toBe(2_000);
    expect(
      ['NETWORK_UNREACHABLE', 'SERVICE_UNAVAILABLE', 'INTERNAL_ERROR', 'FORBIDDEN'].map(
        isUnreachable,
      ),
    ).toEqual([true, true, true, false]);
  });
});
