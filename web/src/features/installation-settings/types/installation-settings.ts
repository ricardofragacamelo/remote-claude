import type { InstallationSetting, InstallationSettingsPayload } from '@remote-claude/contracts';

/** One variable of the environment, as the backend describes it (ADR-033). */
export type Setting = InstallationSetting;

/** The section: every variable, its groups, and whether the person may change them. */
export type SettingsView = InstallationSettingsPayload;

/** One accordion of the section. */
export type SettingGroup = SettingsView['groups'][number];

/** Where the value in force comes from — shown on every row. */
export type SettingSource = Setting['source'];

/** When a change made here takes effect. */
export type SettingApply = Setting['apply'];

/** The three texts of a variable — or of a group, whose `impact` is empty. */
export interface SettingTexts {
  readonly name: string;
  readonly help: string;
  readonly impact: string;
}

/** What the list shows: everything, or one cut of it. */
export const SETTING_FILTERS = [
  'all',
  'changed',
  'runtime',
  'restart',
  'file',
  'rejected',
  'commandLine',
  'database',
  'environment',
  'default',
] as const;
export type SettingFilter = (typeof SETTING_FILTERS)[number];
