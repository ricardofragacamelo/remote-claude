/** Public surface of the configuration of the installation (ADR-033). */
export {
  FILE_REASONS,
  NOTHING_STORED,
  SETTING_APPLIES,
  SETTING_KINDS,
  SETTING_VALUE_MAX_LENGTH,
} from './value-objects/setting-definition.value-object';
export type {
  FileReason,
  SettingApply,
  SettingDefinition,
  SettingKind,
  StoredSetting,
} from './value-objects/setting-definition.value-object';
export { chosenValueOf, shadowOf, sourceOf, stateOf } from './services/setting-state';
export type {
  SettingFacts,
  SettingShadow,
  SettingSource,
  SettingState,
} from './services/setting-state';
export {
  InstallationSettingChangedError,
  InstallationSettingFileOnlyError,
  InstallationSettingInvalidError,
  InstallationSettingNotFoundError,
  InstallationSettingOperatorRequiredError,
  InstallationSettingPreconditionError,
  InstallationSettingTrailUnavailableError,
  SETTINGS_TRAIL_RETRY_AFTER_SECONDS,
} from './errors/installation-settings.errors';
export type { SettingProblem } from './errors/installation-settings.errors';
