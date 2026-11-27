/** What a key pressed in the terminal does besides going to the shell. */
export type TerminalKeyAction =
  'copy' | 'paste' | 'find' | 'leave' | 'previousCommand' | 'nextCommand' | 'accessibleView';

/**
 * The keys of the workbench that a press in the terminal never takes from it (S-161): the palette,
 * and the terminal's own toggle, new and split. Every other key goes to the shell — `Ctrl+P` is its
 * history, `Ctrl+S` its flow control.
 */
export const RESERVED_CHORDS = ['Mod+Shift+P', 'F1', 'Ctrl+`', 'Mod+Alt+T', 'Mod+Shift+5'] as const;

/** The terminal's own keys, in the order the help lists them. */
export const TERMINAL_KEYS: readonly {
  readonly chord: string;
  readonly action: TerminalKeyAction;
}[] = [
  { chord: 'Mod+Shift+C', action: 'copy' },
  { chord: 'Mod+Shift+V', action: 'paste' },
  { chord: 'Mod+F', action: 'find' },
  { chord: 'Mod+ArrowUp', action: 'previousCommand' },
  { chord: 'Mod+ArrowDown', action: 'nextCommand' },
  { chord: 'Alt+F2', action: 'accessibleView' },
  { chord: 'Shift+Escape', action: 'leave' },
];

/** A key press, the part this module reads. */
export interface KeyPress {
  readonly type: string;
  readonly key: string;
  readonly code: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

/** The key a press is: a letter or a digit by the **physical** key, anything else by its name. */
function keyOf(press: KeyPress): string {
  return /^(?:Key[A-Z]|Digit\d)$/.test(press.code) ? press.code.slice(-1) : press.key;
}

/** Whether a press is a chord as the workbench writes it — `Mod` is `Cmd` on a Mac. */
export function matchesChord(press: KeyPress, chord: string, mac: boolean): boolean {
  const parts = chord.split('+');
  const key = String(parts.pop());
  const wants = {
    ctrl: parts.includes('Ctrl') || (!mac && parts.includes('Mod')),
    meta: mac && parts.includes('Mod'),
    shift: parts.includes('Shift'),
    alt: parts.includes('Alt'),
  };

  return (
    keyOf(press).toUpperCase() === key.toUpperCase() &&
    press.ctrlKey === wants.ctrl &&
    press.metaKey === wants.meta &&
    press.shiftKey === wants.shift &&
    press.altKey === wants.alt
  );
}

/**
 * What a key press in the terminal is (plan 12, B-17, B-22): copy (`Ctrl/Cmd+Shift+C`, and
 * `Ctrl/Cmd+C` **only** with a selection — without one it is the shell's interrupt), paste
 * (`Ctrl/Cmd+Shift+V`), find (`Ctrl/Cmd+F`), the previous and next command (`Ctrl/Cmd+↑/↓`), the
 * accessible view (`Alt+F2`), leave the terminal (`Shift+Esc` — no keyboard trap), or `null`: the
 * key goes to the shell.
 */
export function terminalKeyAction(
  press: KeyPress,
  hasSelection: boolean,
  mac: boolean,
): TerminalKeyAction | null {
  if (press.type !== 'keydown') {
    return null;
  }

  if (hasSelection && matchesChord(press, 'Mod+C', mac)) {
    return 'copy';
  }

  return TERMINAL_KEYS.find(({ chord }) => matchesChord(press, chord, mac))?.action ?? null;
}

/** Whether the workbench keeps a press for itself even with the focus in the terminal. */
export function isReservedChord(press: KeyPress, mac: boolean): boolean {
  return RESERVED_CHORDS.some((chord) => matchesChord(press, chord, mac));
}
