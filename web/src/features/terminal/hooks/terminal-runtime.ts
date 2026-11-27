import { applyTheme, useTheme } from '@/shared/hooks/useTheme';
import { logger } from '@/shared/logging/logger';
import { terminalContext } from '../lib/context-text';
import type { TerminalContext } from '../lib/context-text';
import { createInputPacer, FALLBACK_LIMITS } from '../lib/input-pacer';
import type { PacerScheduler } from '../lib/input-pacer';
import { findLinks, isSafeUrl } from '../lib/links';
import type { FoundLink } from '../lib/links';
import { parseShellMark } from '../lib/shell-integration';
import type { ShellMark } from '../lib/shell-integration';
import { isReservedChord, terminalKeyAction } from '../lib/terminal-keys';
import type { TerminalKeyAction } from '../lib/terminal-keys';
import { themeFromTokens } from '../lib/terminal-theme';
import { createView } from '../lib/view-loader';
import type { TerminalChannel } from '../services/terminal-channel.service';
import { patchTerminal } from '../store/panel.store';
import type { TerminalPanelStore } from '../store/panel.store';
import { useTerminalPreferences } from '../store/preferences.store';
import type { CommandMark, TerminalPreferences } from '../types/terminal';
import type { FindOptions, FindResult, TerminalView, ViewMark, ViewOptions } from '../types/view';

/** How long a resize waits for the panel to stop moving before the shell is told (S-132). */
export const RESIZE_DEBOUNCE_MS = 150;

/** How many commands of a terminal the marks remember. */
export const MARKS_KEPT = 500;

/** What a runtime is made with. */
export interface RuntimeDeps {
  readonly folder: string;
  readonly key: string;
  readonly channel: TerminalChannel;
  readonly store: TerminalPanelStore;
  readonly schedule: PacerScheduler;

  /** Opens a file of the folder in the editor, at a line — `null` while there is no editor. */
  readonly openFile: ((path: string, line: number, column: number) => void) | null;
  openUrl(url: string): void;

  /** Whether this is a Mac, where `Cmd` does what `Ctrl` does elsewhere. */
  readonly mac: boolean;

  /** The clipboard, as far as the browser lends it. */
  readonly clipboard: () => Clipboard | undefined;
}

/** One command the marks follow. */
interface Marked {
  readonly id: number;
  readonly mark: ViewMark | null;
  commandLine: string | null;
  exitCode: number | null;
  executed: boolean;
}

/** One terminal of a panel, alive as long as it is — not as long as a component (plan 12, B-16). */
export interface TerminalRuntime {
  readonly key: string;
  /** The server named it: from now on its stream is heard, and its keys go out. */
  bind(terminalId: string, shell: string): void;

  /** Reattaches — the screen is drawn again from the snapshot, never printed twice (S-153). */
  attach(): Promise<void>;

  /** The view, once its chunk is in. */
  whenView(): Promise<TerminalView>;
  mount(container: HTMLElement, leave: () => void): void;
  unmount(): void;

  /** The panel changed size: one resize, after it stops moving. */
  fit(): void;
  size(): { readonly cols: number; readonly rows: number };

  /** A paste the person confirmed, or one that needed no confirmation. */
  paste(text: string): void;
  copy(): void;
  pasteFromClipboard(): void;
  find(query: string, options: FindOptions, direction: 'next' | 'previous'): void;
  clearFind(): void;
  goToCommand(direction: 'previous' | 'next'): void;
  selectCommandOutput(): void;
  copyCommand(): void;

  /** What "send to the agent" and `@terminal` take: the selection, or the last lines (S-148). */
  context(): TerminalContext | null;

  /** The whole scrollback as text — the accessible view (S-135). */
  text(): string;
  clear(): void;
  selectAll(): void;
  focus(): void;

  /** Types a text into the shell as if the person had — "run selection in terminal" (S-149). */
  run(text: string): void;
  dispose(): void;
}

function fontOf(preferences: TerminalPreferences): string {
  return preferences.fontFamily === 'code'
    ? "ui-monospace, 'SFMono-Regular', 'Cascadia Code', Menlo, Consolas, monospace"
    : 'monospace';
}

/** What the view draws with now: the visitor's preferences and the theme on the page. */
export function viewOptions(preferences: TerminalPreferences): ViewOptions {
  return {
    fontSize: preferences.fontSize,
    fontFamily: fontOf(preferences),
    cursorStyle: preferences.cursorStyle,
    cursorBlink: preferences.cursorBlink,
    scrollback: preferences.scrollback,
    theme: themeFromTokens(),
  };
}

/** A record without one of its keys. */
export function without<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([each]) => each !== key));
}

/** The shell's own name, from its path — what an idle prompt's foreground process is. */
function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/**
 * Makes the runtime of one terminal: its view (xterm.js, loaded on demand), the pacing of its keys,
 * its resize, its links, its command marks and what it hands to the agent.
 */
export function createTerminalRuntime(deps: RuntimeDeps): TerminalRuntime {
  const { channel, store, key } = deps;
  let terminalId: string | null = null;
  let shell = '';
  let view: TerminalView | null = null;
  let disposed = false;
  let cwd = deps.folder;
  let cancelResize: (() => void) | null = null;
  let lastSize = { cols: 80, rows: 24 };
  let leave: () => void = () => undefined;
  let stopListening: (() => void) | null = null;
  const pending: string[] = [];
  const marks: Marked[] = [];
  let markCursor = -1;
  let nextMarkId = 1;

  const pacer = createInputPacer(
    (data) => {
      if (terminalId !== null) channel.input(terminalId, data);
    },
    () => channel.limits() ?? FALLBACK_LIMITS,
    deps.schedule,
  );

  const write = (data: string): void => {
    if (view === null) pending.push(data);
    else view.write(data);
  };

  const publishMarks = (): void => {
    const shown: CommandMark[] = marks
      .filter((each) => each.executed)
      .map(({ id, commandLine, exitCode }) => ({ id, commandLine, exitCode }));
    store.setState((state) => ({ marks: { ...state.marks, [key]: shown } }));
  };

  /** A new prompt: the command it will run gets a mark; one that ran nothing loses its own. */
  const promptStarted = (): void => {
    const current = marks.at(-1);

    if (current !== undefined && !current.executed) {
      // An Enter on an empty prompt ran nothing: no mark for it.
      current.mark?.dispose();
      marks.pop();
    }

    marks.push({
      id: nextMarkId++,
      mark: view === null ? null : view.mark(),
      commandLine: null,
      exitCode: null,
      executed: false,
    });
    if (marks.length > MARKS_KEPT) marks.shift()?.mark?.dispose();
  };

  /** What each mark of the shell integration does to the command being followed. */
  const markHandlers: {
    readonly [K in ShellMark['kind']]: (
      mark: Extract<ShellMark, { kind: K }>,
      current: Marked | undefined,
    ) => boolean;
  } = {
    promptStart: () => {
      promptStarted();
      return true;
    },
    commandStart: () => false,
    commandLine: (mark, current) => {
      if (current !== undefined) current.commandLine = mark.commandLine;
      return true;
    },
    executed: (_mark, current) => {
      if (current !== undefined) current.executed = true;
      return true;
    },
    finished: (mark, current) => {
      if (current?.executed !== true) return false;
      current.exitCode = mark.exitCode;
      current.mark?.decorate(mark.exitCode === 0 || mark.exitCode === null ? 'success' : 'failure');
      return true;
    },
    cwd: (mark) => {
      cwd = mark.cwd;
      return false;
    },
  };

  const shellMark = (mark: ShellMark): void => {
    const handle = markHandlers[mark.kind] as (
      mark: ShellMark,
      current: Marked | undefined,
    ) => boolean;

    if (handle(mark, marks.at(-1))) {
      markCursor = -1;
      publishMarks();
    }
  };

  const refuseClipboard = (error: unknown): void => {
    logger.debug({ op: 'clipboard', outcome: 'refused', err: String(error) }, 'clipboard refused');
    store.setState({ clipboardRefused: true });
  };

  const writeClipboard = (text: string): void => {
    const clipboard = deps.clipboard();

    if (clipboard === undefined) {
      refuseClipboard('unavailable');
      return;
    }

    clipboard.writeText(text).catch(refuseClipboard);
  };

  /** A paste the person made: one of several lines asks first, unless the shell brackets it. */
  const requestPaste = (text: string): void => {
    const multiLine = /\r|\n/.test(text.replace(/[\r\n]+$/, ''));
    const asks =
      multiLine &&
      useTerminalPreferences.getState().preferences.pasteWarning &&
      view?.bracketedPaste() !== true;

    if (asks) {
      store.setState({ pasteRequest: { key, text } });
    } else {
      view?.paste(text);
    }
  };

  const openLink = (link: FoundLink): void => {
    if (link.target.kind === 'url') {
      if (isSafeUrl(link.target.url)) deps.openUrl(link.target.url);
      return;
    }

    deps.openFile?.(link.target.path, link.target.line, link.target.column);
  };

  /** The commands that ran, oldest first. */
  const ran = (): Marked[] => marks.filter((each) => each.executed);

  /** The command the person is on — the last one until they moved. */
  const currentIndex = (): number => (markCursor === -1 ? ran().length - 1 : markCursor);

  const lineOf = (marked: Marked | undefined): number => marked?.mark?.line() ?? -1;

  /** The lines of one command: from its prompt to the line before the next one's, or the end. */
  const commandRange = (on: TerminalView, index: number): { start: number; end: number } | null => {
    const marked = ran();
    const start = lineOf(marked[index]);

    if (start < 0) {
      return null;
    }

    const next = lineOf(marked[index + 1]);
    return { start, end: next > start ? next - 1 : Math.max(start, on.lines().length - 1) };
  };

  /** What is selected in the view — nothing before it is there. */
  const selected = (): string => view?.selection() ?? '';

  const runtime: TerminalRuntime = {
    key,
    bind(id, shellPath) {
      terminalId = id;
      shell = baseName(shellPath);
      stopListening?.();
      stopListening = channel.listen(id, {
        output: write,
        titleChanged(title, process) {
          patchTerminal(store, key, {
            title,
            process: process === '' || process === shell ? null : process,
          });
        },
        exited(exit) {
          pacer.dispose();
          patchTerminal(store, key, { status: 'exited', exit, process: null });
        },
        detached() {
          patchTerminal(store, key, { status: 'detached' });
        },
        refused(error) {
          if (error.code === 'TERMINAL_LOCKED') {
            patchTerminal(store, key, { status: 'detached' });
          } else if (error.code === 'TERMINAL_NOT_FOUND') {
            patchTerminal(store, key, { status: 'exited', exit: null, process: null });
          }
        },
      });
    },

    async attach() {
      if (terminalId === null) {
        return;
      }

      const attached = await channel.attach(terminalId);
      const target = await runtime.whenView();
      target.reset();
      target.write(attached.snapshot);
      lastSize = { cols: attached.cols, rows: attached.rows };
      runtime.fit();
    },

    whenView: () => ready,

    mount(container, onLeave) {
      leave = onLeave;
      void ready.then((loaded) => {
        if (!disposed) {
          loaded.mount(container);
          runtime.fit();
        }
      });
    },

    unmount() {
      view?.unmount();
    },

    fit() {
      cancelResize?.();
      cancelResize = deps.schedule(() => {
        cancelResize = null;
        const size = view?.fit() ?? null;

        if (size === null || (size.cols === lastSize.cols && size.rows === lastSize.rows)) {
          return;
        }

        lastSize = size;
        if (terminalId !== null) channel.resize(terminalId, size.cols, size.rows);
      }, RESIZE_DEBOUNCE_MS);
    },

    size: () => lastSize,

    paste(text) {
      view?.paste(text);
    },

    copy() {
      const selection = selected();
      if (selection !== '') writeClipboard(selection);
    },

    pasteFromClipboard() {
      const clipboard = deps.clipboard();

      if (clipboard === undefined) {
        refuseClipboard('unavailable');
        return;
      }

      clipboard.readText().then(requestPaste, refuseClipboard);
    },

    find(query, options, direction) {
      view?.find(query, options, direction);
    },

    clearFind() {
      view?.clearFind();
      store.setState((state) => ({ findResults: without(state.findResults, key) }));
    },

    goToCommand(direction) {
      const count = ran().length;

      if (count === 0) {
        return;
      }

      const from = markCursor === -1 ? count : markCursor;
      markCursor = Math.min(count - 1, Math.max(0, from + (direction === 'next' ? 1 : -1)));
      const range = view === null ? null : commandRange(view, markCursor);
      if (range !== null) view?.scrollToLine(range.start);
    },

    selectCommandOutput() {
      const range = view === null ? null : commandRange(view, currentIndex());
      if (range !== null) view?.selectLines(range.start, range.end);
    },

    copyCommand() {
      const command = ran()[currentIndex()]?.commandLine ?? null;
      if (command !== null) writeClipboard(command);
    },

    context() {
      return view === null ? null : terminalContext(view.selection(), view.lines());
    },

    text: () => (view?.lines() ?? []).join('\n').trimEnd(),

    clear() {
      view?.clear();
    },

    selectAll() {
      view?.selectAll();
    },

    focus() {
      view?.focus();
    },

    run(text) {
      pacer.push(text.endsWith('\n') ? text : `${text}\n`);
    },

    dispose() {
      disposed = true;
      stopListening?.();
      cancelResize?.();
      pacer.dispose();
      for (const each of marks) each.mark?.dispose();
      stopRepaint();
      view?.dispose();
    },
  };

  const keyActions: Readonly<Record<TerminalKeyAction, () => void>> = {
    copy: () => {
      runtime.copy();
    },
    paste: () => {
      runtime.pasteFromClipboard();
    },
    find: () => {
      store.setState({ findOpen: key });
    },
    previousCommand: () => {
      runtime.goToCommand('previous');
    },
    nextCommand: () => {
      runtime.goToCommand('next');
    },
    accessibleView: () => {
      store.setState({ bufferOpen: true });
    },
    leave: () => {
      view?.blur();
      leave();
    },
  };

  const ready = createView(
    {
      data: (data) => {
        pacer.push(data);
      },
      paste: requestPaste,
      key(event) {
        const action = terminalKeyAction(event, selected() !== '', deps.mac);

        if (action === null) {
          return isReservedChord(event, deps.mac);
        }

        event.preventDefault();
        keyActions[action]();
        return true;
      },
      selectionChanged() {
        const selection = selected();
        if (selection !== '' && useTerminalPreferences.getState().preferences.copyOnSelect) {
          writeClipboard(selection);
        }
      },
      shellSequence(data) {
        const mark = parseShellMark(data);
        if (mark !== null) shellMark(mark);
      },
      findResults(result: FindResult) {
        store.setState((state) => ({ findResults: { ...state.findResults, [key]: result } }));
      },
      links: (line) =>
        findLinks(line, { folder: deps.folder, cwd, editor: deps.openFile !== null }),
      openLink,
    },
    viewOptions(useTerminalPreferences.getState().preferences),
  ).then((created) => {
    if (disposed) {
      created.dispose();
    } else {
      view = created;
      for (const data of pending.splice(0)) created.write(data);
    }
    return created;
  });

  // Preferences and the theme apply to the open terminal, without reopening it (S-133, S-158).
  const repaint = (): void => {
    view?.setOptions(viewOptions(useTerminalPreferences.getState().preferences));
  };
  const stopPreferences = useTerminalPreferences.subscribe(repaint);
  const stopTheme = useTheme.subscribe((state) => {
    // The page's class is put on in an effect, after this: the tokens are read for the theme now.
    applyTheme(state.theme);
    repaint();
  });
  const stopRepaint = (): void => {
    stopPreferences();
    stopTheme();
  };

  return runtime;
}
