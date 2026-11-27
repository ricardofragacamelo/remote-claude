import { isRecord } from '@/shared/lib/json';
import {
  createPreferencesStore,
  flag,
  oneOf,
  readPreferences,
} from '@/shared/lib/visitor-preferences';
import type { StorageSource } from '@/shared/lib/visitor-storage';
import type { TerminalPreferences } from '../types/terminal';

/** What somebody who never changed a thing has. */
export const DEFAULT_TERMINAL_PREFERENCES: TerminalPreferences = {
  fontSize: 13,
  fontFamily: 'code',
  cursorStyle: 'block',
  cursorBlink: true,
  scrollback: 5_000,
  copyOnSelect: false,
  pasteWarning: true,
};

/** The values each choice may take. */
export const TERMINAL_FONT_SIZES = [11, 12, 13, 14, 16, 18] as const;
export const TERMINAL_FONTS = ['code', 'system'] as const;
export const CURSOR_STYLES = ['block', 'bar', 'underline'] as const;
export const SCROLLBACK_SIZES = [1_000, 5_000, 10_000, 50_000] as const;

const PREFERENCES_KEY = 'terminal.preferences';

/**
 * Kept preferences, as far as they can be trusted: each one that is not one of its values is its
 * default — a hand-written or older value never breaks the terminal.
 */
export function terminalPreferencesFrom(value: unknown): TerminalPreferences | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const d = DEFAULT_TERMINAL_PREFERENCES;

  return {
    fontSize: oneOf<number>(TERMINAL_FONT_SIZES, value['fontSize'], d.fontSize),
    fontFamily: oneOf(TERMINAL_FONTS, value['fontFamily'], d.fontFamily),
    cursorStyle: oneOf(CURSOR_STYLES, value['cursorStyle'], d.cursorStyle),
    cursorBlink: flag(value['cursorBlink'], d.cursorBlink),
    scrollback: oneOf<number>(SCROLLBACK_SIZES, value['scrollback'], d.scrollback),
    copyOnSelect: flag(value['copyOnSelect'], d.copyOnSelect),
    pasteWarning: flag(value['pasteWarning'], d.pasteWarning),
  };
}

const SPEC = {
  key: PREFERENCES_KEY,
  defaults: DEFAULT_TERMINAL_PREFERENCES,
  parse: terminalPreferencesFrom,
};

/** The preferences this visitor kept — the defaults when the browser keeps nothing (S-157). */
export function initialTerminalPreferences(storage?: StorageSource): TerminalPreferences {
  return readPreferences(SPEC, storage);
}

/**
 * The terminal's preferences, for every terminal of every folder — a convenience of this browser
 * (plan 12, B-21), never the server's: the profiles and the shell integration are the server's,
 * because they change what the shell is born with. Every open terminal takes a change at once,
 * without reopening (S-158).
 */
export const useTerminalPreferences = createPreferencesStore(SPEC);
