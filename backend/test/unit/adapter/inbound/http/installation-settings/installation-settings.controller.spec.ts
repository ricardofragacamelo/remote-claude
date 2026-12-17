import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import {
  InstallationSettingsController,
  revisionOfIfMatch,
} from '@adapter/inbound/http/installation-settings/installation-settings.controller';
import { OMITTED_FROM_LOG } from '@shared/logging/omit-from-log.decorator';
import {
  settingPayload,
  settingsPayload,
} from '@adapter/inbound/http/installation-settings/installation-settings.payload';
import { stateOf } from '@domain/installation-settings';
import type { SettingDefinition, SettingFacts, StoredSetting } from '@domain/installation-settings';
import {
  aSettingDefinition,
  aStoredSetting,
} from '../../../../../support/builders/installation-setting.builder';

function stateWith(
  definition: SettingDefinition,
  overrides: Partial<Omit<SettingFacts, 'definition'>> & { stored?: StoredSetting | null } = {},
) {
  return stateOf({
    definition,
    commandLine: undefined,
    environment: undefined,
    stored: null,
    tableIgnored: false,
    inEffect: undefined,
    rejectedAtBoot: null,
    ...overrides,
  });
}

describe('the revision an If-Match names', () => {
  it.each([
    [undefined, null],
    ['', null],
    ['   ', null],
    ['""', null],
    ['rev-1', 'rev-1'],
    ['"rev-1"', 'rev-1'],
    ['W/"rev-1"', 'rev-1'],
    ['  "0"  ', '0'],
    ['*', '*'],
  ])('%j → %j — S-31, S-52', (header, revision) => {
    expect(revisionOfIfMatch(header)).toBe(revision);
  });
});

describe('a variable in the vocabulary of the contract', () => {
  it('carries every field, the bounds as text and the instant as ISO — S-83', () => {
    const stored = aStoredSetting({ value: '30' });
    const payload = settingPayload(
      stateWith(aSettingDefinition({ options: ['off'] }), {
        stored,
        environment: '60',
        inEffect: '30',
      }),
    );

    expect(payload).toEqual({
      key: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
      id: 'workflowMaxRunsPerHour',
      group: 'workflows',
      engine: null,
      apply: 'runtime',
      fileReason: null,
      secret: false,
      kind: 'number',
      min: '1',
      max: '1000',
      options: ['off'],
      codeDefault: '60',
      commandLineValue: null,
      environmentValue: '60',
      storedValue: '30',
      effectiveValue: '30',
      secretSet: null,
      source: 'database',
      shadowedBy: null,
      pending: false,
      rejectedAtBoot: null,
      revision: 'rev-1',
      updatedAt: '2026-12-17T10:00:00.000Z',
      updatedBy: 'auth|42',
    });
  });

  it('leaves the bounds out when there are none, and the instant when nothing is stored', () => {
    const payload = settingPayload(
      stateWith(aSettingDefinition({ kind: 'text', min: null, max: null })),
    );

    expect(payload).toMatchObject({
      min: null,
      max: null,
      updatedAt: null,
      updatedBy: null,
      revision: '0',
    });
  });

  it('never carries a value of a secret, not even its default — S-22', () => {
    const secret = aSettingDefinition({
      key: 'DATABASE_URL',
      apply: 'file',
      fileReason: 'database',
      secret: true,
      kind: 'text',
      codeDefault: 'postgres://default',
    });

    const payload = settingPayload(
      stateWith(secret, { environment: 'postgres://u:p@h/db', inEffect: 'postgres://u:p@h/db' }),
    );

    expect(payload).toMatchObject({
      codeDefault: null,
      environmentValue: null,
      effectiveValue: null,
      secretSet: true,
    });
    expect(JSON.stringify(payload)).not.toContain('postgres://');
  });

  it('carries the reason a stored value was refused at boot — S-12', () => {
    const payload = settingPayload(
      stateWith(aSettingDefinition(), {
        stored: aStoredSetting({ value: '0' }),
        rejectedAtBoot: 'invalid',
      }),
    );

    expect(payload.rejectedAtBoot).toBe('invalid');
  });
});

describe('the section in the vocabulary of the contract', () => {
  it('lists the groups in the order their first variable comes, with their engine — S-25, S-84', () => {
    const view = {
      canEdit: true,
      tableIgnored: true,
      pendingRestart: 2,
      settings: [
        stateWith(aSettingDefinition({ key: 'RC_A', group: 'workflows' })),
        stateWith(aSettingDefinition({ key: 'RC_B', group: 'sessions' })),
        stateWith(aSettingDefinition({ key: 'RC_C', group: 'sessions', engine: 'test' })),
        stateWith(aSettingDefinition({ key: 'RC_D', group: 'engineOnly', engine: 'test' })),
        stateWith(aSettingDefinition({ key: 'RC_E', group: 'workflows' })),
      ],
    };

    const payload = settingsPayload(view);

    expect(payload).toMatchObject({ canEdit: true, tableIgnored: true, pendingRestart: 2 });
    expect(payload.groups).toEqual([
      { id: 'workflows', engine: null },
      { id: 'sessions', engine: null },
      { id: 'engineOnly', engine: 'test' },
    ]);
    expect(payload.settings.map((each) => each.key)).toEqual([
      'RC_A',
      'RC_B',
      'RC_C',
      'RC_D',
      'RC_E',
    ]);
  });
});

describe('the I/O log of a write — S-44', () => {
  it('leaves the value out of the logged body, whatever variable it is for', () => {
    expect(
      Reflect.getMetadata(OMITTED_FROM_LOG, InstallationSettingsController.prototype.change),
    ).toEqual(['value']);
  });
});
