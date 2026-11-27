import { useCallback, useMemo } from 'react';
import { useStore } from 'zustand';

import { folderTabStore, useFolderTab } from '@/features/workbench';
import type { PanelFacts, TerminalPanelState } from '../store/panel.store';
import type { CommandMark, PanelTerminal } from '../types/terminal';
import { besideOf, terminalController } from './terminal-controller';
import type { TerminalLook } from './terminal-controller';

/** The terminals of a folder tab's panel, and everything that can be done with them. */
export interface TerminalsPanel {
  readonly terminals: readonly PanelTerminal[];
  readonly active: PanelTerminal | null;

  /** The terminals drawn now: the active one's group, side by side (B-18). */
  readonly shown: readonly PanelTerminal[];
  readonly facts: PanelFacts | null;
  readonly loading: boolean;
  readonly refusal: TerminalPanelState['refusal'];
  readonly pasteRequest: TerminalPanelState['pasteRequest'];
  readonly closeRequest: TerminalPanelState['closeRequest'];
  readonly clipboardRefused: boolean;

  /** The commands the shell integration marked in the active terminal — empty without it. */
  readonly commands: readonly CommandMark[];

  /** Whether the shell of the active terminal sent command marks at all (D-12). */
  readonly integrated: boolean;
  readonly maximized: boolean;
  readonly bufferOpen: boolean;
  readonly helpOpen: boolean;
  setBufferOpen(open: boolean): void;
  setHelpOpen(open: boolean): void;

  /** Opens the find bar of the active terminal. */
  openFind(): void;
  open(profile?: string): void;
  /** Opens a terminal beside one — the active one without a key. */
  split(beside?: string): void;
  close(key: string): void;

  /** Closes the active terminal — asking first when a program runs in it. */
  kill(): void;
  confirmClose(): void;
  cancelClose(): void;
  reattach(key: string): void;
  activate(key: string): void;

  /** Names a terminal — `null` or blank gives it back the shell's title. */
  rename(key: string, name: string | null): void;
  restyle(key: string, look: TerminalLook): void;
  confirmPaste(): void;
  cancelPaste(): void;
  dismissRefusal(): void;
  dismissClipboard(): void;
  clear(): void;
  selectAll(): void;
  setMaximized(maximized: boolean): void;
  goToCommand(direction: 'previous' | 'next'): void;
  selectCommandOutput(): void;
  copyCommand(): void;
  focus(): void;
}

/**
 * The terminals of **one folder tab** (plan 12, B-16) — its own store, never another tab's — and the
 * actions of the panel. What the runtime holds outlives this hook: the tab not on screen keeps its
 * terminals attached (S-125).
 */
export function useTerminals(folder: string): TerminalsPanel {
  const controller = terminalController(folder);
  const state = useStore(controller.store);
  const { panelMaximized } = useFolderTab(folder);
  const active = state.terminals.find((terminal) => terminal.key === state.active) ?? null;
  const shown = useMemo(
    () =>
      active === null ? [] : state.terminals.filter((terminal) => terminal.group === active.group),
    [active, state.terminals],
  );
  const activeKey = active?.key ?? null;
  const commands = activeKey === null ? undefined : state.marks[activeKey];
  const onActive = useCallback(
    (act: (key: string) => void) => {
      if (activeKey !== null) act(activeKey);
    },
    [activeKey],
  );

  return {
    terminals: state.terminals,
    active,
    shown,
    facts: state.facts,
    loading: state.loading,
    refusal: state.refusal,
    pasteRequest: state.pasteRequest,
    closeRequest: state.closeRequest,
    clipboardRefused: state.clipboardRefused,
    commands: commands ?? [],
    integrated: commands !== undefined,
    maximized: panelMaximized,
    bufferOpen: state.bufferOpen,
    helpOpen: state.helpOpen,
    setBufferOpen: (open) => {
      controller.store.setState({ bufferOpen: open });
      if (!open) onActive((key) => controller.runtime(key)?.focus());
    },
    setHelpOpen: (open) => {
      controller.store.setState({ helpOpen: open });
    },
    openFind: () => {
      onActive((key) => controller.store.setState({ findOpen: key }));
    },
    open: (profile) => {
      void controller.open(profile === undefined ? {} : { profile });
    },
    split: (beside) => {
      void controller.open(besideOf(beside ?? activeKey));
    },
    close: (key) => {
      controller.close(key);
    },
    kill: () => {
      onActive((key) => {
        controller.close(key);
      });
    },
    confirmClose: () => {
      const request = controller.store.getState().closeRequest;
      if (request !== null) controller.close(request.key, true);
    },
    cancelClose: () => {
      controller.store.setState({ closeRequest: null });
    },
    reattach: (key) => {
      void controller.reattach(key);
    },
    activate: (key) => {
      controller.activate(key);
    },
    rename: (key, name) => {
      controller.rename(key, name);
    },
    restyle: (key, look) => {
      controller.restyle(key, look);
    },
    confirmPaste: () => {
      const request = controller.store.getState().pasteRequest;
      controller.store.setState({ pasteRequest: null });
      if (request !== null) controller.runtime(request.key)?.paste(request.text);
    },
    cancelPaste: () => {
      controller.store.setState({ pasteRequest: null });
    },
    dismissRefusal: () => {
      controller.store.setState({ refusal: null });
    },
    dismissClipboard: () => {
      controller.store.setState({ clipboardRefused: false });
    },
    clear: () => {
      onActive((key) => controller.runtime(key)?.clear());
    },
    selectAll: () => {
      onActive((key) => controller.runtime(key)?.selectAll());
    },
    setMaximized: (maximized) => {
      folderTabStore(folder).getState().setPanelMaximized(maximized);
    },
    goToCommand: (direction) => {
      onActive((key) => controller.runtime(key)?.goToCommand(direction));
    },
    selectCommandOutput: () => {
      onActive((key) => controller.runtime(key)?.selectCommandOutput());
    },
    copyCommand: () => {
      onActive((key) => controller.runtime(key)?.copyCommand());
    },
    focus: () => {
      onActive((key) => controller.runtime(key)?.focus());
    },
  };
}
