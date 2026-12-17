import type { Setting, SettingFilter, SettingTexts } from '../types/installation-settings';

/** Whether a variable belongs to one cut of the list. */
export function matchesFilter(setting: Setting, filter: SettingFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'changed':
      return setting.revision !== '0';
    case 'runtime':
    case 'restart':
    case 'file':
      return setting.apply === filter;
    case 'rejected':
      return setting.rejectedAtBoot !== null;
    default:
      return setting.source === filter;
  }
}

const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * Whether a variable answers a search: by its friendly name, its variable, what it is for and what
 * it does — in the language on screen, accents ignored. The empty search answers everything.
 */
export function matchesSearch(setting: Setting, texts: SettingTexts, query: string): boolean {
  const wanted = fold(query.trim());
  if (wanted === '') {
    return true;
  }
  return [texts.name, setting.key, texts.help, texts.impact].some((text) =>
    fold(text).includes(wanted),
  );
}

/** What a group still shows under a search and a filter. */
export function visibleSettings(
  settings: readonly Setting[],
  filter: SettingFilter,
  query: string,
  textsOf: (setting: Setting) => SettingTexts,
): Setting[] {
  return settings.filter(
    (setting) => matchesFilter(setting, filter) && matchesSearch(setting, textsOf(setting), query),
  );
}
