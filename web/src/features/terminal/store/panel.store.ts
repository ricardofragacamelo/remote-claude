import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';

import { perFolder } from '@/shared/lib/per-folder';
import type { CommandMark, PanelRefusal, PanelTerminal } from '../types/terminal';
import type { FindResult } from '../types/view';

/** What the panel knows of the server for this folder, from `GET /terminals`. */
export interface PanelFacts {
  readonly enabled: boolean;
  readonly stepUpUntil: string | null;
  readonly maxPerUser: number;
  readonly maxConcurrent: number;
}

/** The terminals of **one folder tab** (plan 12, B-16) — never one global list. */
export interface TerminalPanelState {
  readonly terminals: readonly PanelTerminal[];

  /** The key of the terminal with the focus — `null` with none. */
  readonly active: string | null;

  /** `null` until the first `GET /terminals` answered. */
  readonly facts: PanelFacts | null;
  readonly loading: boolean;

  /** The last open refused — what the panel says instead of a terminal. */
  readonly refusal: PanelRefusal | null;

  /** A paste of several lines, waiting for the person to say yes (S-131). */
  readonly pasteRequest: { readonly key: string; readonly text: string } | null;

  /** A terminal with a program in the foreground, waiting for the person to say close (S-139). */
  readonly closeRequest: { readonly key: string; readonly process: string } | null;

  /** The commands the shell integration marked, per terminal key (D-12). */
  readonly marks: Readonly<Record<string, readonly CommandMark[]>>;

  /** The clipboard was refused — said once, with what to do (S-134). */
  readonly clipboardRefused: boolean;

  /** The key of the terminal whose find bar is open — `null` with none. */
  readonly findOpen: string | null;

  /** Where the find of each terminal stands. */
  readonly findResults: Readonly<Record<string, FindResult>>;

  /** Whether the active terminal is shown as text, for a screen reader (S-135). */
  readonly bufferOpen: boolean;

  /** Whether the help of the panel is open. */
  readonly helpOpen: boolean;
}

export type TerminalPanelStore = StoreApi<TerminalPanelState>;

const INITIAL: TerminalPanelState = {
  terminals: [],
  active: null,
  facts: null,
  loading: false,
  refusal: null,
  pasteRequest: null,
  closeRequest: null,
  marks: {},
  clipboardRefused: false,
  findOpen: null,
  findResults: {},
  bufferOpen: false,
  helpOpen: false,
};

const panels = perFolder<TerminalPanelStore>(() => createStore<TerminalPanelState>(() => INITIAL));

/** The terminals of a folder tab — the same store for everybody who asks. */
export function terminalPanelStore(folder: string): TerminalPanelStore {
  return panels.of(folder);
}

/** Lets go of a folder's panel — or every one's for `null`. */
export function forgetTerminalPanel(folder: string | null): void {
  panels.forget(folder);
}

/** Changes one terminal of a panel, by its key. */
export function patchTerminal(
  store: TerminalPanelStore,
  key: string,
  patch: Partial<PanelTerminal>,
): void {
  store.setState((state) => ({
    terminals: state.terminals.map((terminal) =>
      terminal.key === key ? { ...terminal, ...patch } : terminal,
    ),
  }));
}
