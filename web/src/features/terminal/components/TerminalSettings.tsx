import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { onOffChoices, SettingChoice } from '@/features/settings';
import { useTerminalProfiles } from '../hooks/useTerminalProfiles';
import {
  CURSOR_STYLES,
  DEFAULT_TERMINAL_PREFERENCES,
  SCROLLBACK_SIZES,
  TERMINAL_FONT_SIZES,
  TERMINAL_FONTS,
  useTerminalPreferences,
} from '../store/preferences.store';
import type { TerminalPreferences } from '../types/terminal';
import { ProfilesEditor } from './ProfilesEditor';
import { ServerFacts } from './ServerFacts';

/** The options of the section, as Settings' search finds them — named in full. */
export const TERMINAL_SETTING_OPTIONS = [
  { id: 'terminalServer', labelKey: 'terminal.settingsServer.title' },
  { id: 'terminalProfiles', labelKey: 'terminal.settingsProfiles.title' },
  { id: 'terminalShellIntegration', labelKey: 'terminal.settings.shellIntegration' },
  { id: 'terminalFont', labelKey: 'terminal.settings.font' },
  { id: 'terminalFontSize', labelKey: 'terminal.settings.fontSize' },
  { id: 'terminalCursor', labelKey: 'terminal.settings.cursor' },
  { id: 'terminalCursorBlink', labelKey: 'terminal.settings.cursorBlink' },
  { id: 'terminalScrollback', labelKey: 'terminal.settings.scrollback' },
  { id: 'terminalCopyOnSelect', labelKey: 'terminal.settings.copyOnSelect' },
  { id: 'terminalPasteWarning', labelKey: 'terminal.settings.pasteWarning' },
] as const;

type Value = string | number | boolean;

/** One preference of this browser: the values it takes, and what each is called. */
interface PreferenceOption {
  readonly id: string;
  readonly key: keyof TerminalPreferences;
  readonly legendKey: string;
  readonly descriptionKey: string;
  readonly values: readonly Value[];
  label(value: Value, t: TFunction): string;
}

const ON_OFF: readonly Value[] = [true, false];

function onOff(value: Value, t: TFunction): string {
  return value === true ? t('terminal.settings.on') : t('terminal.settings.off');
}

/** The keys of each named value, said in full so the catalogue check sees them. */
const NAMED: Readonly<Record<TerminalPreferences['fontFamily' | 'cursorStyle'], string>> = {
  code: 'terminal.settings.fontCode',
  system: 'terminal.settings.fontSystem',
  block: 'terminal.settings.cursorBlock',
  bar: 'terminal.settings.cursorBar',
  underline: 'terminal.settings.cursorUnderline',
};

function named(value: Value, t: TFunction): string {
  return t(NAMED[value as keyof typeof NAMED]);
}

const OPTIONS: readonly PreferenceOption[] = [
  {
    id: 'terminalFont',
    key: 'fontFamily',
    legendKey: 'terminal.settings.font',
    descriptionKey: 'terminal.settings.fontDescription',
    values: TERMINAL_FONTS,
    label: named,
  },
  {
    id: 'terminalFontSize',
    key: 'fontSize',
    legendKey: 'terminal.settings.fontSize',
    descriptionKey: 'terminal.settings.fontSizeDescription',
    values: TERMINAL_FONT_SIZES,
    label: (value, t) => t('terminal.settings.pixels', { value }),
  },
  {
    id: 'terminalCursor',
    key: 'cursorStyle',
    legendKey: 'terminal.settings.cursor',
    descriptionKey: 'terminal.settings.cursorDescription',
    values: CURSOR_STYLES,
    label: named,
  },
  {
    id: 'terminalCursorBlink',
    key: 'cursorBlink',
    legendKey: 'terminal.settings.cursorBlink',
    descriptionKey: 'terminal.settings.cursorBlinkDescription',
    values: ON_OFF,
    label: onOff,
  },
  {
    id: 'terminalScrollback',
    key: 'scrollback',
    legendKey: 'terminal.settings.scrollback',
    descriptionKey: 'terminal.settings.scrollbackDescription',
    values: SCROLLBACK_SIZES,
    label: (value, t) => t('terminal.settings.lines', { count: Number(value) }),
  },
  {
    id: 'terminalCopyOnSelect',
    key: 'copyOnSelect',
    legendKey: 'terminal.settings.copyOnSelect',
    descriptionKey: 'terminal.settings.copyOnSelectDescription',
    values: ON_OFF,
    label: onOff,
  },
  {
    id: 'terminalPasteWarning',
    key: 'pasteWarning',
    legendKey: 'terminal.settings.pasteWarning',
    descriptionKey: 'terminal.settings.pasteWarningDescription',
    values: ON_OFF,
    label: onOff,
  },
];

/** One preference as radio buttons — each value as text, and back to itself on a change. */
function PreferenceChoice({ option }: { readonly option: PreferenceOption }): React.JSX.Element {
  const { t } = useTranslation();
  const current = useTerminalPreferences((state) => state.preferences[option.key]);
  const set = useTerminalPreferences((state) => state.set);
  const fallback = DEFAULT_TERMINAL_PREFERENCES[option.key];
  const keep = (value: Value): void => {
    set(option.key, value as never);
  };

  return (
    <SettingChoice
      id={option.id}
      legend={t(option.legendKey)}
      description={t(option.descriptionKey)}
      value={String(current)}
      choices={option.values.map((value) => ({
        value: String(value),
        label: option.label(value, t),
      }))}
      defaultLabel={option.label(fallback, t)}
      isDefault={current === fallback}
      onChange={(text) => {
        keep(option.values.find((value) => String(value) === text) as Value);
      }}
      onRestore={() => {
        keep(fallback);
      }}
    />
  );
}

/** The shell integration — the server's, since it changes what the shell is born with (D-12). */
function ShellIntegrationChoice(): React.JSX.Element | null {
  const { t } = useTranslation();
  const { profiles, save, saving } = useTerminalProfiles();

  if (profiles === undefined) {
    return null;
  }

  const keep = (shellIntegration: boolean): void => {
    void save({
      custom: profiles.profiles
        .filter((profile) => profile.source === 'custom')
        .map(({ name, path, args }) => ({ name, path, args })),
      defaultProfile: profiles.defaultProfile,
      shellIntegration,
    });
  };

  return (
    <SettingChoice
      id="terminalShellIntegration"
      legend={t('terminal.settings.shellIntegration')}
      description={
        saving ? t('terminal.settings.saving') : t('terminal.settings.shellIntegrationDescription')
      }
      value={profiles.shellIntegration ? 'on' : 'off'}
      choices={onOffChoices(t)}
      defaultLabel={t('terminal.settings.on')}
      isDefault={profiles.shellIntegration}
      onChange={(value) => {
        keep(value === 'on');
      }}
      onRestore={() => {
        keep(true);
      }}
    />
  );
}

/**
 * Settings › Terminal (plan 12, B-21): what the server decides, read only and with why (S-156); the
 * shell profiles and the default, kept on the server; the shell integration; and this browser's own
 * preferences — font, size, cursor, scrollback, copy on select, the paste warning —, which every open
 * terminal takes at once (S-158). A browser that keeps nothing has the defaults (S-157).
 */
export function TerminalSettings(): React.JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <ServerFacts />
      <ProfilesEditor />
      <ShellIntegrationChoice />
      {OPTIONS.map((option) => (
        <PreferenceChoice key={option.id} option={option} />
      ))}
    </div>
  );
}
