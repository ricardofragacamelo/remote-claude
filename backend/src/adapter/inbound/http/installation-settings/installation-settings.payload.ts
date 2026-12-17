import type { InstallationSetting, InstallationSettingsPayload } from '@remote-claude/contracts';

import type { SettingsView } from '@application/installation-settings';
import type { SettingState } from '@domain/installation-settings';

const text = (value: number | null): string | null => (value === null ? null : String(value));

/** One variable in the vocabulary of the contract. */
export function settingPayload(state: SettingState): InstallationSetting {
  const { definition } = state;
  return {
    key: definition.key,
    id: definition.id,
    group: definition.group,
    engine: definition.engine,
    apply: definition.apply,
    fileReason: definition.fileReason,
    secret: definition.secret,
    kind: definition.kind,
    min: text(definition.min),
    max: text(definition.max),
    options: [...definition.options],
    codeDefault: definition.secret ? null : definition.codeDefault,
    commandLineValue: state.commandLineValue,
    environmentValue: state.environmentValue,
    storedValue: state.storedValue,
    effectiveValue: state.effectiveValue,
    secretSet: state.secretSet,
    source: state.source,
    shadowedBy: state.shadowedBy,
    pending: state.pending,
    rejectedAtBoot: state.rejectedAtBoot as InstallationSetting['rejectedAtBoot'],
    revision: state.revision,
    updatedAt: state.updatedAt?.toISOString() ?? null,
    updatedBy: state.updatedBy,
  };
}

/** The section, with its accordions in the order their first variable comes. */
export function settingsPayload(view: SettingsView): InstallationSettingsPayload {
  const groups = new Map<string, string | null>();
  for (const { definition } of view.settings) {
    if (!groups.has(definition.group)) {
      groups.set(definition.group, definition.engine);
    }
  }
  return {
    canEdit: view.canEdit,
    tableIgnored: view.tableIgnored,
    pendingRestart: view.pendingRestart,
    groups: [...groups].map(([id, engine]) => ({ id, engine })),
    settings: view.settings.map(settingPayload),
  };
}
