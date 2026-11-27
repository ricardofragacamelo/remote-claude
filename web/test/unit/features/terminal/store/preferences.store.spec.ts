import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TERMINAL_PREFERENCES,
  initialTerminalPreferences,
  terminalPreferencesFrom,
  useTerminalPreferences,
} from '@/features/terminal/store/preferences.store';

describe('the visitor’s preferences of the terminal — plan 12, B-21', () => {
  it('are the defaults when the browser keeps nothing, or refuses — S-157', () => {
    const blocked = () => {
      throw new Error('SecurityError: storage is blocked');
    };

    expect(initialTerminalPreferences(blocked)).toEqual(DEFAULT_TERMINAL_PREFERENCES);
    expect(
      initialTerminalPreferences(() => ({ getItem: () => null, setItem: () => undefined })),
    ).toEqual(DEFAULT_TERMINAL_PREFERENCES);
  });

  it('keep what can be trusted of a kept value, and the default for the rest', () => {
    expect(terminalPreferencesFrom('x')).toBeUndefined();
    expect(
      terminalPreferencesFrom({
        fontSize: 16,
        fontFamily: 'comic',
        cursorStyle: 'bar',
        cursorBlink: 'yes',
        scrollback: 10_000,
        copyOnSelect: true,
      }),
    ).toEqual({
      ...DEFAULT_TERMINAL_PREFERENCES,
      fontSize: 16,
      cursorStyle: 'bar',
      scrollback: 10_000,
      copyOnSelect: true,
    });
  });

  it('change one at a time, and keep it for this browser', () => {
    useTerminalPreferences.getState().set('fontSize', 18);

    expect(useTerminalPreferences.getState().preferences.fontSize).toBe(18);
    expect(localStorage.getItem('rc.visitor.terminal.preferences')).toContain('18');
  });
});
