/** Public surface of the configuration of the installation on the screen (ADR-033). */
export { InstallationSettingsUseCases } from './installation-settings.use-cases';
export type { SettingsView } from './installation-settings.use-cases';
export {
  LIVE_CONFIGURATION,
  SETTINGS_CATALOG,
  SETTINGS_TRAIL,
  STORED_SETTINGS,
} from './ports/installation-settings.ports';
export type {
  LiveConfiguration,
  RemoveOutcome,
  SettingsCatalog,
  SettingsTrail,
  StoredChange,
  StoredSettings,
  StoreOutcome,
} from './ports/installation-settings.ports';
