import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ViewEvents, ViewOptions } from '@/features/terminal/types/view';

/**
 * The xterm.js adapter of the port, against a stand-in of the parts of xterm.js it calls: xterm.js
 * draws only in a real browser, and is exercised for real end to end (plan 12, D-11). Checked here
 * is the adapter's own work — what it asks of xterm.js for each call of the port.
 */
const xterm = vi.hoisted(() => {
  type Handler<T> = (value: T) => void;

  class FakeMarker {
    isDisposed = false;
    line = 7;
    dispose(): void {
      this.isDisposed = true;
    }
  }

  class FakeDecoration {
    disposed = false;
    render: Handler<HTMLElement> | null = null;
    onRender(handler: Handler<HTMLElement>): void {
      this.render = handler;
    }
    dispose(): void {
      this.disposed = true;
    }
  }

  class FakeTerminal {
    static last: FakeTerminal | null = null;
    options: Record<string, unknown>;
    cols = 80;
    rows = 24;
    modes = { bracketedPasteMode: false };
    written: string[] = [];
    opened: HTMLElement | null = null;
    addons: unknown[] = [];
    data: Handler<string> | null = null;
    selectionHandler: (() => void) | null = null;
    keyHandler: ((event: KeyboardEvent) => boolean) | null = null;
    osc: ((data: string) => boolean) | null = null;
    linkProvider: {
      provideLinks(y: number, callback: (links: unknown[] | undefined) => void): void;
    } | null = null;
    decorations: FakeDecoration[] = [];
    calls: string[] = [];
    selection = 'picked';
    buffer = {
      active: {
        length: 2,
        getLine: (index: number) =>
          index < 2
            ? { translateToString: () => (index === 0 ? 'see https://x.dev' : 'two') }
            : undefined,
      },
    };
    parser = {
      registerOscHandler: (ident: number, handler: (data: string) => boolean) => {
        if (ident === 633) this.osc = handler;
      },
    };

    constructor(options: Record<string, unknown>) {
      this.options = { ...options };
      FakeTerminal.last = this;
    }
    loadAddon(addon: unknown): void {
      this.addons.push(addon);
    }
    onData(handler: Handler<string>): void {
      this.data = handler;
    }
    onSelectionChange(handler: () => void): void {
      this.selectionHandler = handler;
    }
    attachCustomKeyEventHandler(handler: (event: KeyboardEvent) => boolean): void {
      this.keyHandler = handler;
    }
    registerLinkProvider(provider: FakeTerminal['linkProvider']): void {
      this.linkProvider = provider;
    }
    open(host: HTMLElement): void {
      this.opened = host;
      this.calls.push('open');
    }
    write(data: string): void {
      this.written.push(data);
    }
    reset(): void {
      this.calls.push('reset');
    }
    clear(): void {
      this.calls.push('clear');
    }
    focus(): void {
      this.calls.push('focus');
    }
    blur(): void {
      this.calls.push('blur');
    }
    paste(text: string): void {
      this.calls.push(`paste:${text}`);
    }
    getSelection(): string {
      return this.selection;
    }
    selectAll(): void {
      this.calls.push('selectAll');
    }
    selectLines(start: number, end: number): void {
      this.calls.push(`selectLines:${String(start)}-${String(end)}`);
    }
    scrollToLine(line: number): void {
      this.calls.push(`scrollToLine:${String(line)}`);
    }
    registerMarker(): FakeMarker {
      return new FakeMarker();
    }
    registerDecoration(): FakeDecoration {
      const decoration = new FakeDecoration();
      this.decorations.push(decoration);
      return decoration;
    }
    dispose(): void {
      this.calls.push('dispose');
    }
  }

  class FitAddon {
    fits = 0;
    fit(): void {
      this.fits += 1;
    }
  }

  class SearchAddon {
    calls: unknown[][] = [];
    results: Handler<{ resultIndex: number; resultCount: number }> | null = null;
    onDidChangeResults(handler: Handler<{ resultIndex: number; resultCount: number }>): void {
      this.results = handler;
    }
    findNext(...args: unknown[]): boolean {
      this.calls.push(['next', ...args]);
      return true;
    }
    findPrevious(...args: unknown[]): boolean {
      this.calls.push(['previous', ...args]);
      return true;
    }
    clearDecorations(): void {
      this.calls.push(['clear']);
    }
  }

  return { FakeTerminal, FitAddon, SearchAddon };
});

vi.mock('@xterm/xterm', () => ({ Terminal: xterm.FakeTerminal }));
vi.mock('@xterm/addon-fit', () => ({ FitAddon: xterm.FitAddon }));
vi.mock('@xterm/addon-search', () => ({ SearchAddon: xterm.SearchAddon }));
vi.mock('@xterm/xterm/css/xterm.css', () => ({}));

const { createXtermView } = await import('@/features/terminal/lib/xterm-view');

const theme = {
  background: 'bg',
  foreground: 'fg',
  cursor: 'cur',
  cursorAccent: 'acc',
  selectionBackground: 'sel',
  black: 'k',
  red: 'r',
  green: 'g',
  yellow: 'y',
  blue: 'b',
  magenta: 'm',
  cyan: 'c',
  white: 'w',
  brightBlack: 'K',
  brightRed: 'R',
  brightGreen: 'G',
  brightYellow: 'Y',
  brightBlue: 'B',
  brightMagenta: 'M',
  brightCyan: 'C',
  brightWhite: 'W',
};

const options: ViewOptions = {
  fontSize: 13,
  fontFamily: 'mono',
  cursorStyle: 'bar',
  cursorBlink: false,
  scrollback: 1000,
  theme,
};

function events(): ViewEvents & { log: unknown[][] } {
  const log: unknown[][] = [];
  return {
    log,
    data: (data) => log.push(['data', data]),
    paste: (text) => log.push(['paste', text]),
    key: (event) => {
      log.push(['key', event.key]);
      return event.key === 'F1';
    },
    selectionChanged: () => log.push(['selection']),
    shellSequence: (data) => log.push(['osc', data]),
    findResults: (result) => log.push(['find', result]),
    links: (line) =>
      line.startsWith('see')
        ? [{ start: 5, end: 17, target: { kind: 'url', url: 'https://x.dev' } }]
        : [],
    openLink: (link) => log.push(['open', link.target]),
  };
}

function terminal(): InstanceType<typeof xterm.FakeTerminal> {
  const last = xterm.FakeTerminal.last;
  if (last === null) throw new Error('no terminal');
  return last;
}

describe('the xterm.js view — plan 12, D-11', () => {
  beforeEach(() => {
    xterm.FakeTerminal.last = null;
  });

  it('is made with the options, the screen reader mode, fit and search', () => {
    createXtermView(events(), options);

    expect(terminal().options).toMatchObject({
      fontSize: 13,
      cursorStyle: 'bar',
      scrollback: 1000,
      screenReaderMode: true,
      theme: { background: 'bg' },
    });
    expect(terminal().addons).toHaveLength(2);
  });

  it('opens once in the first container, and moves between containers keeping everything', () => {
    const view = createXtermView(events(), options);
    const first = document.createElement('div');
    const second = document.createElement('div');
    document.body.append(first, second);

    expect(view.fit()).toBeNull();
    view.mount(first);
    view.mount(second);

    expect(terminal().calls.filter((call) => call === 'open')).toHaveLength(1);
    expect(second.firstElementChild).toBe(terminal().opened);
    expect(view.fit()).toEqual({ cols: 80, rows: 24 });
    view.unmount();
    expect(second.childElementCount).toBe(0);
    first.remove();
    second.remove();
  });

  it('hands what happens to its holder: data, selection, keys, the marks', () => {
    const heard = events();
    createXtermView(heard, options);

    terminal().data?.('ls\r');
    terminal().selectionHandler?.();
    expect(terminal().keyHandler?.(new KeyboardEvent('keydown', { key: 'F1' }))).toBe(false);
    expect(terminal().keyHandler?.(new KeyboardEvent('keydown', { key: 'a' }))).toBe(true);
    expect(terminal().osc?.('A')).toBe(true);

    expect(heard.log).toEqual([
      ['data', 'ls\r'],
      ['selection'],
      ['key', 'F1'],
      ['key', 'a'],
      ['osc', 'A'],
    ]);
  });

  it('takes a paste before xterm.js sees it — S-131', () => {
    const heard = events();
    const view = createXtermView(heard, options);
    const container = document.createElement('div');
    view.mount(container);
    const paste = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: { getData(type: string): string };
    };
    Object.defineProperty(paste, 'clipboardData', { value: { getData: () => 'a\nb' } });

    container.firstElementChild?.dispatchEvent(paste);
    const empty = new Event('paste', { bubbles: true, cancelable: true });
    container.firstElementChild?.dispatchEvent(empty);

    expect(paste.defaultPrevented).toBe(true);
    expect(heard.log).toEqual([
      ['paste', 'a\nb'],
      ['paste', ''],
    ]);
  });

  it('offers only the links its holder found, and opens them through it', () => {
    const heard = events();
    createXtermView(heard, options);
    const found: unknown[][] = [];

    terminal().linkProvider?.provideLinks(1, (links) => found.push(links ?? []));
    terminal().linkProvider?.provideLinks(2, (links) => found.push([links]));
    terminal().linkProvider?.provideLinks(9, (links) => found.push([links]));
    const [link] = found[0] as { text: string; activate(): void; range: unknown }[];
    link?.activate();

    expect(link?.text).toBe('https://x.dev');
    expect(link?.range).toEqual({ start: { x: 5, y: 1 }, end: { x: 17, y: 1 } });
    expect(found[1]).toEqual([undefined]);
    expect(found[2]).toEqual([undefined]);
    expect(heard.log).toContainEqual(['open', { kind: 'url', url: 'https://x.dev' }]);
  });

  it('passes every call of the port to xterm.js', () => {
    const view = createXtermView(events(), options);

    view.write('x');
    view.reset();
    view.clear();
    view.focus();
    view.blur();
    view.paste('p');
    view.selectAll();
    view.selectLines(1, 2);
    view.scrollToLine(3);
    view.setOptions({ ...options, fontSize: 16, theme: { ...theme, background: 'dark' } });
    terminal().modes.bracketedPasteMode = true;

    expect(terminal().written).toEqual(['x']);
    expect(view.selection()).toBe('picked');
    expect(view.lines()).toEqual(['see https://x.dev', 'two']);
    terminal().buffer.active.length = 3;
    expect(view.lines()).toEqual(['see https://x.dev', 'two', '']);
    expect(view.bracketedPaste()).toBe(true);
    expect(terminal().options).toMatchObject({ fontSize: 16, theme: { background: 'dark' } });
    expect(terminal().calls).toEqual([
      'reset',
      'clear',
      'focus',
      'blur',
      'paste:p',
      'selectAll',
      'selectLines:1-2',
      'scrollToLine:3',
    ]);
    view.dispose();
    expect(terminal().calls.at(-1)).toBe('dispose');
  });

  it('finds forwards and backwards, lighting every match, and says how many — S-143', () => {
    const heard = events();
    const view = createXtermView(heard, options);
    const search = terminal().addons[1] as InstanceType<typeof xterm.SearchAddon>;
    const find = { regex: true, caseSensitive: false, wholeWord: true };

    view.find('err', find, 'next');
    view.find('err', find, 'previous');
    view.clearFind();
    search.results?.({ resultIndex: 1, resultCount: 4 });

    expect(search.calls[0]).toEqual([
      'next',
      'err',
      expect.objectContaining({
        regex: true,
        wholeWord: true,
        decorations: expect.objectContaining({ matchBackground: 'sel' }),
      }),
    ]);
    expect(search.calls[1]?.[0]).toBe('previous');
    expect(search.calls[2]).toEqual(['clear']);
    expect(heard.log).toContainEqual(['find', { index: 1, count: 4 }]);
  });

  it('keeps marks that know their line and draw how the command ended — S-147', () => {
    const view = createXtermView(events(), options);
    const mark = view.mark();

    expect(mark?.line()).toBe(7);
    mark?.decorate('failure');
    mark?.decorate('success');
    const [first, second] = terminal().decorations;
    const element = document.createElement('div');
    second?.render?.(element);
    mark?.dispose();

    expect(first?.disposed).toBe(true);
    expect(element.classList.contains('bg-success')).toBe(true);
    expect(mark?.line()).toBe(-1);
  });
});
