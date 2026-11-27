import { act } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

import { setTerminalDeps, forgetTerminals } from '@/features/terminal/hooks/terminal-controller';
import { setViewFactory } from '@/features/terminal/lib/view-loader';
import { setTerminalChannel } from '@/features/terminal/services/terminal-socket';
import { forgetTerminalPanel } from '@/features/terminal/store/panel.store';
import { forgetOutput } from '@/features/terminal/store/output.store';
import {
  DEFAULT_TERMINAL_PREFERENCES,
  useTerminalPreferences,
} from '@/features/terminal/store/preferences.store';
import type { FoundLink } from '@/features/terminal/lib/links';
import type {
  FindOptions,
  TerminalView,
  ViewEvents,
  ViewMark,
  ViewOptions,
} from '@/features/terminal/types/view';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { setAccessToken } from '@/shared/api/credentials';
import { wsClient } from '@/shared/api/ws';
import { installFakeWebSocket } from './fake-websocket';
import type { InstalledWebSocket } from './fake-websocket';

const AT = '2026-11-26T12:00:00.000Z';

/** A mark of the fake view: where it is, and what it was drawn with. */
export class FakeMark implements ViewMark {
  outcome: 'success' | 'failure' | null = null;
  disposed = false;

  constructor(public at: number) {}

  line(): number {
    return this.disposed ? -1 : this.at;
  }

  decorate(outcome: 'success' | 'failure'): void {
    this.outcome = outcome;
  }

  dispose(): void {
    this.disposed = true;
  }
}

/**
 * The view of a terminal in jsdom (plan 12, D-11): it draws nothing and records everything — what
 * was written, the options, the finds — and lets a test act as the person (type, paste, press, pick
 * a link) through the events the real view would fire.
 */
export class FakeView implements TerminalView {
  readonly written: string[] = [];
  readonly options: ViewOptions[] = [];
  readonly pasted: string[] = [];
  readonly finds: { query: string; options: FindOptions; direction: 'next' | 'previous' }[] = [];
  readonly marks: FakeMark[] = [];
  readonly selected: [number, number][] = [];
  readonly scrolled: number[] = [];
  container: HTMLElement | null = null;
  host = document.createElement('div');
  selectionText = '';
  buffer: string[] = [];
  bracketed = false;
  size: { cols: number; rows: number } | null = { cols: 100, rows: 30 };
  cursorLine = 0;
  resets = 0;
  clears = 0;
  focuses = 0;
  blurs = 0;
  disposed = false;
  findCleared = 0;
  allSelected = 0;

  constructor(
    readonly events: ViewEvents,
    initial: ViewOptions,
  ) {
    this.options.push(initial);
    this.host.dataset['testid'] = 'terminal-view';
  }

  mount(container: HTMLElement): void {
    this.container = container;
    container.append(this.host);
  }

  unmount(): void {
    this.host.remove();
    this.container = null;
  }

  write(data: string): void {
    this.written.push(data);
  }

  reset(): void {
    this.resets += 1;
    this.written.length = 0;
  }

  clear(): void {
    this.clears += 1;
  }

  fit(): { cols: number; rows: number } | null {
    return this.container === null ? null : this.size;
  }

  focus(): void {
    this.focuses += 1;
  }

  blur(): void {
    this.blurs += 1;
  }

  paste(text: string): void {
    this.pasted.push(text);
    this.events.data(text);
  }

  selection(): string {
    return this.selectionText;
  }

  selectAll(): void {
    this.allSelected += 1;
  }

  selectLines(start: number, end: number): void {
    this.selected.push([start, end]);
  }

  lines(): readonly string[] {
    return this.buffer;
  }

  bracketedPaste(): boolean {
    return this.bracketed;
  }

  setOptions(options: ViewOptions): void {
    this.options.push(options);
  }

  find(query: string, options: FindOptions, direction: 'next' | 'previous'): void {
    this.finds.push({ query, options, direction });
  }

  clearFind(): void {
    this.findCleared += 1;
  }

  mark(): ViewMark {
    const mark = new FakeMark(this.cursorLine);
    this.marks.push(mark);
    return mark;
  }

  scrollToLine(line: number): void {
    this.scrolled.push(line);
  }

  dispose(): void {
    this.disposed = true;
  }

  /** The person typed. */
  type(data: string): void {
    act(() => {
      this.events.data(data);
    });
  }

  /** A key press reaches the view — answers whether it was taken from the shell. */
  press(init: KeyboardEventInit): boolean {
    let taken = false;
    act(() => {
      taken = this.events.key(new KeyboardEvent('keydown', init));
    });
    return taken;
  }

  /** The shell printed an `OSC 633`. */
  shell(data: string): void {
    act(() => {
      this.events.shellSequence(data);
    });
  }

  links(line: string): readonly FoundLink[] {
    return this.events.links(line);
  }
}

/** The views made while installed, oldest first. */
export interface FakeViews {
  readonly made: FakeView[];
  last(): FakeView;
}

/** Stands the fake view in for xterm.js. */
export function installFakeViews(): FakeViews {
  const made: FakeView[] = [];
  setViewFactory((events, options) => {
    const view = new FakeView(events, options);
    made.push(view);
    return Promise.resolve(view);
  });

  return {
    made,
    last() {
      const view = made.at(-1);
      if (view === undefined) throw new Error('no terminal view was made');
      return view;
    },
  };
}

/** Puts everything of the terminal back as a page that never had one. */
export function resetTerminals(): void {
  forgetTerminals(null);
  forgetTerminalPanel(null);
  forgetOutput(null);
  setTerminalDeps(null);
  setTerminalChannel(null);
  setViewFactory();
  useTerminalPreferences.setState({ preferences: DEFAULT_TERMINAL_PREFERENCES });
}

// Every spec that drives a terminal starts from a page that never had one.
afterEach(() => {
  resetTerminals();
});

/** One live terminal, as `GET /terminals` lists it. */
export function aListedTerminal(terminalId: string, folder = '/srv/app') {
  return {
    terminalId,
    folder,
    profile: 'bash',
    shell: '/bin/bash',
    cols: 80,
    rows: 24,
    startedAt: AT,
  };
}

/** `GET /terminals`, as the backend answers it. */
export function aListing(
  terminals: readonly ReturnType<typeof aListedTerminal>[] = [],
  overrides: Partial<{ enabled: boolean; satisfiedUntil: string | null }> = {},
) {
  return {
    terminals,
    enabled: overrides.enabled ?? true,
    stepUp: {
      satisfiedUntil:
        'satisfiedUntil' in overrides ? overrides.satisfiedUntil : '2999-01-01T00:00:00.000Z',
    },
    limits: { maxPerUser: 4, maxConcurrent: 16 },
  };
}

/** `GET /terminals/profiles`, as the backend answers it. */
export function someProfiles(
  custom: readonly { name: string; path: string; args: string[] }[] = [],
) {
  return {
    profiles: [
      { name: 'bash', path: '/bin/bash', args: [], source: 'account' as const },
      { name: 'zsh', path: '/usr/bin/zsh', args: [], source: 'detected' as const },
      ...custom.map((profile) => ({ ...profile, source: 'custom' as const })),
    ],
    defaultProfile: null,
    shellIntegration: true,
  };
}

/** What the fake HTTP answers. */
export interface TerminalRoutes {
  /** The folder tabs the server keeps — what Settings › Terminal asks about. */
  openFolders?: readonly string[];
  list?: (folder: string) => unknown;
  profiles?: () => unknown;
  save?: (body: unknown) => unknown;
}

/** The terminal's HTTP routes, answered as the test says — an `AppError` is thrown. */
export function fakeTerminalApi(routes: TerminalRoutes = {}) {
  const answer = (value: unknown): Promise<unknown> =>
    value instanceof AppError ? Promise.reject(value) : Promise.resolve(value);

  const answers: Readonly<Record<string, (query: URLSearchParams) => unknown>> = {
    '/terminals': (query) => routes.list?.(query.get('folder') ?? '') ?? aListing(),
    '/terminals/profiles': () => routes.profiles?.() ?? someProfiles(),
    '/workspaces/open-folders': () => ({
      folders: (routes.openFolders ?? []).map((path) => ({
        path,
        rootLabel: 'Projects',
        state: 'available',
      })),
    }),
  };

  const get = vi.spyOn(api, 'get').mockImplementation((path: string) => {
    const [route = '', query = ''] = path.split('?');
    const route_ = answers[route];

    return route_ === undefined
      ? new Promise(() => undefined)
      : answer(route_(new URLSearchParams(query)));
  });

  const put = vi
    .spyOn(api, 'put')
    .mockImplementation((_path: string, body: unknown) =>
      answer(routes.save?.(body) ?? someProfiles()),
    );

  return { get, put };
}

/** The app's one socket client over a fake platform socket, connected and ready. */
export interface TerminalSocket {
  readonly sockets: InstalledWebSocket;
  receive(...frames: Record<string, unknown>[]): void;
  sent(type?: string): Record<string, unknown>[];
  lastSent(type: string): Record<string, unknown>;

  /** Answers the last command of a type with an ack, by `correlationId`. */
  answer(type: string, answeredBy: string, payload: Record<string, unknown>): void;

  /** Refuses the last command of a type with an `error`, by `correlationId`. */
  refuse(type: string, code: string, messageKey: string, params?: Record<string, unknown>): void;
  drop(): void;
  reconnect(): void;
  close(): void;
}

function readyFrame(limits: Record<string, unknown>): Record<string, unknown> {
  return {
    v: 1,
    id: `ready-${String(Math.random())}`,
    kind: 'ack',
    type: 'connection.ready',
    ts: AT,
    payload: { connectionId: 'c1', serverVersion: '1', limits },
  };
}

/** A terminal event, numbered by its terminal. */
export function terminalEvent(
  type: string,
  seq: number,
  payload: Record<string, unknown>,
): Record<string, unknown> {
  return { v: 1, id: `ev-${type}-${String(seq)}`, kind: 'event', type, ts: AT, seq, payload };
}

/** The real `wsClient`, connected to a fake socket and ready. */
export function aTerminalSocket(
  limits: Record<string, unknown> = { maxFrameBytes: 65_536, maxFramesPerSecond: 20 },
): TerminalSocket {
  setAccessToken('token-1');
  const sockets = installFakeWebSocket();
  const receive = (...frames: Record<string, unknown>[]): void => {
    act(() => {
      for (const frame of frames) sockets.latest.receive(frame);
    });
  };
  const sent = (type?: string): Record<string, unknown>[] =>
    sockets.created
      .flatMap((socket) => socket.frames())
      .filter((frame) => type === undefined || frame['type'] === type);
  const lastSent = (type: string): Record<string, unknown> => {
    const frame = sent(type).at(-1);
    if (frame === undefined) throw new Error(`nothing of type ${type} was sent`);
    return frame;
  };

  act(() => {
    wsClient.connect();
    sockets.latest.open();
  });
  receive(readyFrame(limits));

  return {
    sockets,
    receive,
    sent,
    lastSent,
    answer(type, answeredBy, payload) {
      const command = lastSent(type);
      receive({
        v: 1,
        id: `ack-${String(command['id'])}`,
        kind: 'ack',
        type: answeredBy,
        ts: AT,
        correlationId: command['id'],
        payload,
      });
    },
    refuse(type, code, messageKey, params = {}) {
      const command = lastSent(type);
      receive({
        v: 1,
        id: `err-${String(command['id'])}`,
        kind: 'error',
        type: 'error',
        ts: AT,
        traceId: 'trace-1',
        correlationId: command['id'],
        payload: { code, messageKey, params },
      });
    },
    drop() {
      act(() => {
        sockets.latest.drop();
      });
    },
    reconnect() {
      act(() => {
        wsClient.reconnect();
        sockets.latest.open();
      });
      receive(readyFrame(limits));
    },
    close() {
      act(() => {
        wsClient.close();
      });
      setAccessToken(null);
    },
  };
}

/** Lets promises settle — the answers of the fake HTTP, the view's chunk. */
export async function settle(): Promise<void> {
  await act(async () => {
    for (let round = 0; round < 5; round += 1) await Promise.resolve();
  });
}
