import type { SettingDefinition, StoredSetting } from '@domain/installation-settings';

/** A variable of the catalogue: a `runtime` number, unless the test says otherwise (ADR-033). */
export function aSettingDefinition(overrides: Partial<SettingDefinition> = {}): SettingDefinition {
  return {
    key: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
    id: 'workflowMaxRunsPerHour',
    group: 'workflows',
    engine: null,
    apply: 'runtime',
    fileReason: null,
    secret: false,
    kind: 'number',
    min: 1,
    max: 1000,
    options: [],
    codeDefault: '60',
    ...overrides,
  };
}

/** A row of `installation_settings`. */
export function aStoredSetting(overrides: Partial<StoredSetting> = {}): StoredSetting {
  return {
    key: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
    value: '30',
    revision: 'rev-1',
    updatedAt: new Date('2026-12-17T10:00:00.000Z'),
    updatedBy: 'auth|42',
    ...overrides,
  };
}
