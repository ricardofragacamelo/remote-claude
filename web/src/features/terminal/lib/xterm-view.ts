import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { Terminal } from '@xterm/xterm';
import type { IDecoration, ILink, IMarker } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';

import type { FoundLink } from './links';
import type { TerminalView, ViewEvents, ViewMark, ViewOptions } from '../types/view';

/** The class each outcome of a command draws in the margin with — roles of the theme. */
const OUTCOME_CLASS = { success: 'bg-success', failure: 'bg-destructive' } as const;

function terminalOptions(options: ViewOptions) {
  return {
    fontSize: options.fontSize,
    fontFamily: options.fontFamily,
    cursorStyle: options.cursorStyle,
    cursorBlink: options.cursorBlink,
    scrollback: options.scrollback,
    theme: { ...options.theme },
  };
}

function markOf(terminal: Terminal, marker: IMarker): ViewMark {
  let decoration: IDecoration | undefined;

  return {
    line: () => (marker.isDisposed ? -1 : marker.line),
    decorate(outcome) {
      decoration?.dispose();
      decoration = terminal.registerDecoration({ marker, width: 1, x: 0 });
      decoration?.onRender((element) => {
        element.classList.add('rc-terminal-mark', OUTCOME_CLASS[outcome]);
      });
    },
    dispose() {
      decoration?.dispose();
      marker.dispose();
    },
  };
}

/**
 * The view on xterm.js (plan 12, D-11): the DOM renderer — slower under a flood, better with a
 * screen reader and in any browser — with its screen reader mode on, fit to its container, the
 * search of the scrollback, and our links: only what {@link ViewEvents.links} found is a link.
 *
 * A paste is taken before xterm.js sees it, so the holder can ask before a multi-line one runs;
 * `OSC 633` goes to the holder, which reads the command marks from it.
 */
export function createXtermView(events: ViewEvents, options: ViewOptions): TerminalView {
  const terminal = new Terminal({
    ...terminalOptions(options),
    screenReaderMode: true,
    allowProposedApi: true,
    convertEol: false,
  });
  const fit = new FitAddon();
  const search = new SearchAddon();
  const host = document.createElement('div');
  host.className = 'h-full w-full';
  let opened = false;
  let theme = options.theme;

  terminal.loadAddon(fit);
  terminal.loadAddon(search);
  terminal.onData((data) => {
    events.data(data);
  });
  terminal.onSelectionChange(() => {
    events.selectionChanged();
  });
  terminal.attachCustomKeyEventHandler((event) => !events.key(event));
  terminal.parser.registerOscHandler(633, (data) => {
    events.shellSequence(data);
    return true;
  });
  search.onDidChangeResults(({ resultIndex, resultCount }) => {
    events.findResults({ index: resultIndex, count: resultCount });
  });
  terminal.registerLinkProvider({
    provideLinks(y, callback) {
      const text = terminal.buffer.active.getLine(y - 1)?.translateToString(true) ?? '';
      const found = events.links(text).map((link: FoundLink): ILink => ({
        range: { start: { x: link.start, y }, end: { x: link.end, y } },
        text: text.slice(link.start - 1, link.end),
        activate: () => {
          events.openLink(link);
        },
      }));
      callback(found.length === 0 ? undefined : found);
    },
  });

  // Before xterm.js reads it: a paste of several lines is the holder's to confirm (S-131).
  host.addEventListener(
    'paste',
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      events.paste(event.clipboardData?.getData('text/plain') ?? '');
    },
    true,
  );

  const decorations = () => ({
    matchBackground: theme.selectionBackground,
    activeMatchBackground: theme.cursor,
    matchOverviewRuler: theme.foreground,
    activeMatchColorOverviewRuler: theme.cursor,
  });

  return {
    mount(container) {
      container.append(host);

      if (!opened) {
        terminal.open(host);
        opened = true;
      }
    },
    unmount() {
      host.remove();
    },
    write: (data) => {
      terminal.write(data);
    },
    reset: () => {
      terminal.reset();
    },
    clear: () => {
      terminal.clear();
    },
    fit() {
      if (!host.isConnected) {
        return null;
      }

      fit.fit();
      return { cols: terminal.cols, rows: terminal.rows };
    },
    focus: () => {
      terminal.focus();
    },
    blur: () => {
      terminal.blur();
    },
    paste: (text) => {
      terminal.paste(text);
    },
    selection: () => terminal.getSelection(),
    selectAll: () => {
      terminal.selectAll();
    },
    selectLines: (start, end) => {
      terminal.selectLines(start, end);
    },
    lines() {
      const buffer = terminal.buffer.active;
      return Array.from(
        { length: buffer.length },
        (_, index) => buffer.getLine(index)?.translateToString(true) ?? '',
      );
    },
    bracketedPaste: () => terminal.modes.bracketedPasteMode,
    setOptions(next) {
      theme = next.theme;
      Object.assign(terminal.options, terminalOptions(next));
    },
    find(query, findOptions, direction) {
      const searchOptions = { ...findOptions, decorations: decorations() };

      if (direction === 'next') {
        search.findNext(query, searchOptions);
      } else {
        search.findPrevious(query, searchOptions);
      }
    },
    clearFind: () => {
      search.clearDecorations();
    },
    mark: () => markOf(terminal, terminal.registerMarker(0)),
    scrollToLine: (line) => {
      terminal.scrollToLine(line);
    },
    dispose() {
      host.remove();
      terminal.dispose();
    },
  };
}
