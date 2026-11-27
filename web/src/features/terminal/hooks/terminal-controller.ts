import { openFile } from '@/features/editor';
import type { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { fetchTerminals } from '../services/terminal.service';
import { terminalChannel } from '../services/terminal-socket';
import type { OpenedTerminal, TerminalChannel } from '../services/terminal-channel.service';
import { forgetTerminalPanel, patchTerminal, terminalPanelStore } from '../store/panel.store';
import type { PanelFacts, TerminalPanelStore } from '../store/panel.store';
import type {
  ListedTerminal,
  PanelRefusal,
  PanelTerminal,
  TerminalColor,
  TerminalIcon,
  TerminalListing,
} from '../types/terminal';
import { createTerminalRuntime, without } from './terminal-runtime';
import type { RuntimeDeps, TerminalRuntime } from './terminal-runtime';

/** How a terminal looks on its tab — its icon, its colour. */
export type TerminalLook = Partial<{ readonly icon: TerminalIcon; readonly color: TerminalColor }>;

/** What opening a terminal takes: a profile (the default without one) and the group to join. */
export interface OpenOptions {
  readonly profile?: string;

  /** The key of a terminal to open beside — "split". A group of its own without it. */
  readonly beside?: string;
}

/** The terminals of one folder tab, and everything that can be done to them (plan 12, B-16…B-20). */
export interface TerminalController {
  readonly store: TerminalPanelStore;

  /**
   * Asks the server which terminals of the folder are alive, and reattaches those this panel does
   * not have — what a reload does (S-123). It only **adds**: an answer that arrives after a terminal
   * was opened never takes it away (S-128).
   */
  load(): Promise<void>;
  open(options?: OpenOptions): Promise<void>;

  /**
   * Closes a terminal — asking first, naming it, when a program runs in it (S-139); with `force`,
   * without asking.
   */
  close(key: string, force?: boolean): void;

  /** Takes a terminal back from another window (S-155). */
  reattach(key: string): Promise<void>;
  activate(key: string): void;
  rename(key: string, name: string | null): void;

  /** Gives a terminal an icon or a colour — kept while it lives (S-138). */
  restyle(key: string, look: TerminalLook): void;
  runtime(key: string): TerminalRuntime | undefined;

  /** The runtime of the terminal with the focus. */
  activeRuntime(): TerminalRuntime | undefined;

  /**
   * Types a text into the active terminal — "Run selection in terminal" (S-149). With no live one,
   * one is opened first, under the same step-up as any open; refused, the text goes nowhere.
   */
  runInTerminal(text: string): Promise<void>;

  /** The folder tab closed: its terminals are let go of here. */
  dispose(): void;
}

/** What a controller is made with — the real channel and services, or a test's. */
export interface ControllerDeps {
  readonly channel: TerminalChannel;
  readonly list: (folder: string) => Promise<TerminalListing>;
  readonly runtimeDeps: Omit<RuntimeDeps, 'folder' | 'key' | 'channel' | 'store'>;
}

let nextKey = 1;

/** A key of ours for a terminal, from the moment it is asked for. */
function newKey(): string {
  const key = `t${String(nextKey)}`;
  nextKey += 1;
  return key;
}

function aTerminal(key: string, group: string, profile: string | null): PanelTerminal {
  return {
    terminalId: null,
    key,
    profile,
    status: 'connecting',
    title: null,
    process: null,
    name: null,
    icon: 'terminal',
    color: 'default',
    group,
    exit: null,
    reconnected: false,
    error: null,
  };
}

/** What the panel says for a refused open or attach. */
export function refusalOf(error: AppError, facts: PanelFacts | null): PanelRefusal {
  const number = (name: string): number | null => {
    const value = error.params[name];
    return typeof value === 'number' ? value : null;
  };

  switch (error.code) {
    case 'TERMINAL_DISABLED':
      return { kind: 'disabled' };
    case 'STEP_UP_REQUIRED':
      return { kind: 'stepUp', maxAgeSeconds: number('maxAgeSeconds') ?? 300 };
    case 'TERMINAL_LIMIT_REACHED':
      return { kind: 'limit', limit: number('limit') ?? facts?.maxPerUser ?? 0 };
    default:
      return { kind: 'failed', error };
  }
}

/** What opening beside a terminal takes — a group of its own without one. */
export function besideOf(key: string | null): OpenOptions {
  return key === null ? {} : { beside: key };
}

function profileOf(options: OpenOptions): { profile?: string } {
  return options.profile === undefined ? {} : { profile: options.profile };
}

function factsOf(listing: TerminalListing): PanelFacts {
  return {
    enabled: listing.enabled,
    stepUpUntil: listing.stepUpUntil,
    maxPerUser: listing.maxPerUser,
    maxConcurrent: listing.maxConcurrent,
  };
}

/** Makes the controller of one folder's terminals. */
export function createTerminalController(folder: string, deps: ControllerDeps): TerminalController {
  const store = terminalPanelStore(folder);
  const runtimes = new Map<string, TerminalRuntime>();
  const { channel } = deps;
  let everReady = channel.isReady();

  const terminals = (): readonly PanelTerminal[] => store.getState().terminals;

  const runtimeFor = (key: string): TerminalRuntime => {
    const created = createTerminalRuntime({ ...deps.runtimeDeps, folder, key, channel, store });
    runtimes.set(key, created);
    return created;
  };

  const remove = (key: string): void => {
    runtimes.get(key)?.dispose();
    runtimes.delete(key);
    store.setState((state) => {
      const index = state.terminals.findIndex((terminal) => terminal.key === key);
      const left = state.terminals.filter((terminal) => terminal.key !== key);
      const neighbour = left[Math.min(Math.max(0, index - 1), left.length - 1)];

      return {
        terminals: left,
        marks: without(state.marks, key),
        findResults: without(state.findResults, key),
        active: state.active === key ? (neighbour?.key ?? null) : state.active,
        closeRequest: state.closeRequest?.key === key ? null : state.closeRequest,
        findOpen: state.findOpen === key ? null : state.findOpen,
      };
    });
  };

  const attach = async (key: string, reconnected: boolean): Promise<void> => {
    const runtime = runtimes.get(key);

    if (runtime === undefined || !channel.isReady()) {
      // The socket is not up yet: its coming up attaches what waits (S-123).
      return;
    }

    patchTerminal(store, key, { status: 'connecting', error: null });

    try {
      await runtime.attach();
      patchTerminal(store, key, { status: 'live', reconnected });
    } catch (error) {
      const refused = error as AppError;

      if (refused.code === 'TERMINAL_NOT_FOUND') {
        patchTerminal(store, key, { status: 'exited', exit: null });
        return;
      }

      patchTerminal(store, key, { error: refused });

      if (refused.code !== 'NETWORK_UNREACHABLE') {
        store.setState((state) => ({ refusal: refusalOf(refused, state.facts) }));
      }
    }
  };

  const adopt = (listed: ListedTerminal): void => {
    const key = newKey();
    store.setState((state) => ({
      terminals: [...state.terminals, aTerminal(key, key, listed.profile)],
      active: state.active ?? key,
    }));
    patchTerminal(store, key, { terminalId: listed.terminalId });
    runtimeFor(key).bind(listed.terminalId, listed.shell);
    void attach(key, false);
  };

  const list = async (): Promise<TerminalListing | null> => {
    store.setState({ loading: true });

    try {
      const listing = await deps.list(folder);
      store.setState({ facts: factsOf(listing), loading: false });
      return listing;
    } catch (error) {
      logger.debug({ op: 'terminal.list', err: String(error) }, 'terminal list failed');
      store.setState({ loading: false, refusal: { kind: 'failed', error: error as AppError } });
      return null;
    }
  };

  /**
   * The socket came back: the terminals of this panel are listed and reattached — never opened again
   * (S-127). One the server no longer has, and that existed before the list was asked, ended.
   */
  const reconnected = async (): Promise<void> => {
    const waiting = terminals().flatMap(({ terminalId, key, status }) =>
      terminalId !== null && (status === 'live' || status === 'connecting')
        ? [{ terminalId, key, live: status === 'live' }]
        : [],
    );
    const listing = await list();
    const alive = new Set(listing?.terminals.map((terminal) => terminal.terminalId));

    for (const terminal of waiting) {
      if (listing === null || alive.has(terminal.terminalId)) {
        void attach(terminal.key, terminal.live);
      } else {
        patchTerminal(store, terminal.key, { status: 'exited', exit: null, process: null });
      }
    }
  };

  /** A terminal asked for: on the panel at once, connecting, with its runtime. */
  const begin = (key: string, options: OpenOptions): TerminalRuntime => {
    const beside = terminals().find((terminal) => terminal.key === options.beside);
    const terminal = aTerminal(key, beside?.group ?? key, options.profile ?? null);
    store.setState((state) => ({
      terminals: [...state.terminals, terminal],
      active: key,
      refusal: null,
    }));
    return runtimeFor(key);
  };

  /** The server opened it: its stream is heard from now on. */
  const settle = (key: string, runtime: TerminalRuntime, opened: OpenedTerminal): void => {
    // A list answered meanwhile may have adopted it already: the one asked for stays.
    for (const each of terminals()) {
      if (each.terminalId === opened.terminalId && each.key !== key) remove(each.key);
    }

    runtime.bind(opened.terminalId, opened.shell);
    patchTerminal(store, key, {
      terminalId: opened.terminalId,
      profile: opened.profile,
      status: 'live',
    });
    runtime.fit();
  };

  /** An open refused: the panel says why, and a disabled terminal stays disabled. */
  const refuse = (error: AppError): void => {
    const refusal = refusalOf(error, store.getState().facts);
    store.setState((state) => ({
      refusal,
      facts:
        refusal.kind === 'disabled' && state.facts !== null
          ? { ...state.facts, enabled: false }
          : state.facts,
    }));
  };

  const stopReady = channel.onReady(() => {
    if (everReady) {
      void reconnected();
      return;
    }

    everReady = true;
    for (const terminal of terminals()) {
      if (terminal.terminalId !== null && terminal.status === 'connecting')
        void attach(terminal.key, false);
    }
  });

  const controller: TerminalController = {
    store,

    async load() {
      const listing = await list();

      for (const listed of listing?.terminals ?? []) {
        const known = terminals().some((terminal) => terminal.terminalId === listed.terminalId);
        if (!known) adopt(listed);
      }
    },

    async open(options = {}) {
      if (store.getState().facts?.enabled === false) {
        store.setState({ refusal: { kind: 'disabled' } });
        return;
      }

      const key = newKey();
      const runtime = begin(key, options);

      try {
        const opened = await channel.open({ folder, ...runtime.size(), ...profileOf(options) });
        settle(key, runtime, opened);
      } catch (error) {
        remove(key);
        refuse(error as AppError);
      }
    },

    close(key, force = false) {
      const terminal = terminals().find((each) => each.key === key);

      if (terminal === undefined) {
        return;
      }

      if (!force && terminal.status === 'live' && terminal.process !== null) {
        store.setState({ closeRequest: { key, process: terminal.process } });
        return;
      }

      if (terminal.terminalId !== null && terminal.status !== 'exited') {
        channel.close(terminal.terminalId);
      }

      remove(key);
    },

    reattach: (key) => attach(key, false),

    activate(key) {
      store.setState({ active: key });
    },

    rename(key, name) {
      const trimmed = name?.trim() ?? '';
      patchTerminal(store, key, { name: trimmed === '' ? null : trimmed });
    },

    restyle(key, look) {
      patchTerminal(store, key, look);
    },

    runtime: (key) => runtimes.get(key),

    activeRuntime() {
      const active = store.getState().active;
      return active === null ? undefined : runtimes.get(active);
    },

    async runInTerminal(text) {
      const { active, terminals: all } = store.getState();
      const shown = all.find((terminal) => terminal.key === active);

      if (shown?.status !== 'live') {
        await controller.open();
      }

      const now = store.getState();
      const live = now.terminals.find((terminal) => terminal.key === now.active);
      if (live?.status === 'live') runtimes.get(live.key)?.run(text);
    },

    dispose() {
      stopReady();
      // The folder tab is going: this page stops watching its terminals, which the server then
      // ends once the grace period is over (S-141) — never right away, and never another window's.
      for (const terminal of store.getState().terminals) {
        if (terminal.status === 'live' && terminal.terminalId !== null) {
          channel.detach(terminal.terminalId);
        }
      }
      for (const runtime of runtimes.values()) runtime.dispose();
      runtimes.clear();
      forgetTerminalPanel(folder);
    },
  };

  return controller;
}

const controllers = new Map<string, TerminalController>();

const realSchedule: RuntimeDeps['schedule'] = (body, delayMs) => {
  const timer = setTimeout(body, delayMs);
  return () => {
    clearTimeout(timer);
  };
};

/** The deps of the app: the one socket, the HTTP list, the editor of plan 07 and the clipboard. */
function appDeps(): ControllerDeps {
  return {
    channel: terminalChannel(),
    list: fetchTerminals,
    runtimeDeps: {
      schedule: realSchedule,
      openFile: null,
      openUrl: (url) => {
        globalThis.open(url, '_blank', 'noopener,noreferrer');
      },
      mac: /Mac|iPhone|iPad/.test(navigator.platform),
      clipboard: () => navigator.clipboard as Clipboard | undefined,
    },
  };
}

let makeDeps: () => ControllerDeps = appDeps;

/** The controller of a folder's terminals — the same one for everybody who asks. */
export function terminalController(folder: string): TerminalController {
  const existing = controllers.get(folder);

  if (existing !== undefined) {
    return existing;
  }

  const deps = makeDeps();
  const created = createTerminalController(folder, {
    ...deps,
    runtimeDeps: {
      ...deps.runtimeDeps,
      openFile:
        deps.runtimeDeps.openFile ??
        ((path, line) => {
          openFile(folder, path, { line });
        }),
    },
  });
  controllers.set(folder, created);
  return created;
}

/** Lets go of a folder's terminals — or every folder's for `null`. */
export function forgetTerminals(folder: string | null): void {
  for (const [each, controller] of controllers) {
    if (folder === null || each === folder) {
      controller.dispose();
      controllers.delete(each);
    }
  }
}

/** Stands other deps in — what a test does — or puts the app's back. */
export function setTerminalDeps(next: (() => ControllerDeps) | null): void {
  makeDeps = next ?? appDeps;
}

/** The controller of a folder, when this page made one — never makes it (what `@terminal` asks). */
export function existingController(folder: string): TerminalController | undefined {
  return controllers.get(folder);
}
