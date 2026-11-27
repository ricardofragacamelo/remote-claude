import { describe, expect, it } from 'vitest';

import {
  isReservedChord,
  matchesChord,
  terminalKeyAction,
} from '@/features/terminal/lib/terminal-keys';
import type { KeyPress } from '@/features/terminal/lib/terminal-keys';

function press(key: string, init: Partial<KeyPress> = {}): KeyPress {
  return {
    type: 'keydown',
    key,
    code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...init,
  };
}

describe('the keys of the terminal — plan 12, B-17, B-22', () => {
  it('copies with Ctrl+Shift+C, and with Ctrl+C only while something is selected', () => {
    expect(terminalKeyAction(press('C', { ctrlKey: true, shiftKey: true }), false, false)).toBe(
      'copy',
    );
    expect(terminalKeyAction(press('c', { ctrlKey: true }), true, false)).toBe('copy');
    // Without a selection, Ctrl+C is the shell's interrupt.
    expect(terminalKeyAction(press('c', { ctrlKey: true }), false, false)).toBeNull();
  });

  it('reads Cmd as Ctrl on a Mac', () => {
    expect(terminalKeyAction(press('v', { metaKey: true, shiftKey: true }), false, true)).toBe(
      'paste',
    );
    expect(
      terminalKeyAction(press('v', { ctrlKey: true, shiftKey: true }), false, true),
    ).toBeNull();
  });

  it.each([
    [press('f', { ctrlKey: true }), 'find'],
    [press('ArrowUp', { ctrlKey: true }), 'previousCommand'],
    [press('ArrowDown', { ctrlKey: true }), 'nextCommand'],
    [press('F2', { altKey: true }), 'accessibleView'],
    [press('Escape', { shiftKey: true }), 'leave'],
  ])('knows its own keys', (event, action) => {
    expect(terminalKeyAction(event, false, false)).toBe(action);
  });

  it('leaves every other key — and every key up — to the shell', () => {
    expect(terminalKeyAction(press('p', { ctrlKey: true }), false, false)).toBeNull();
    expect(terminalKeyAction(press('Escape'), false, false)).toBeNull();
    expect(
      terminalKeyAction({ ...press('f', { ctrlKey: true }), type: 'keyup' }, false, false),
    ).toBeNull();
  });

  it('keeps for the workbench only the palette and the terminal toggle, new and split — S-161', () => {
    expect(isReservedChord(press('P', { ctrlKey: true, shiftKey: true }), false)).toBe(true);
    expect(isReservedChord(press('`', { ctrlKey: true, code: 'Backquote' }), false)).toBe(true);
    expect(
      isReservedChord(press('5', { ctrlKey: true, shiftKey: true, code: 'Digit5' }), false),
    ).toBe(true);
    expect(isReservedChord(press('t', { metaKey: true, altKey: true }), true)).toBe(true);
    expect(isReservedChord(press('p', { ctrlKey: true }), false)).toBe(false);
    expect(isReservedChord(press('s', { ctrlKey: true }), false)).toBe(false);
  });

  it('matches a chord by its modifiers exactly', () => {
    expect(matchesChord(press('F1'), 'F1', false)).toBe(true);
    expect(matchesChord(press('F1', { shiftKey: true }), 'F1', false)).toBe(false);
  });
});
