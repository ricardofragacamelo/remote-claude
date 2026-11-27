import type { Envelope } from '@remote-claude/contracts';

import { AppError } from '@/shared/api/errors';
import type { ConnectionLimits, ConnectionStatus } from '@/shared/api/ws-client';
import { logger } from '@/shared/logging/logger';
import type { ExitReason, TerminalExit } from '../types/terminal';

/** The part of the socket client the terminal needs — what a test hands a fake of. */
export interface TerminalTransport {
  issue(type: string, payload: Readonly<Record<string, unknown>>): string | null;
  observe(listener: (frame: Envelope) => void): () => void;
  onStatus(watcher: (status: ConnectionStatus) => void): () => void;
  limits(): ConnectionLimits | null;
}

/** What `terminal.opened` answers. */
export interface OpenedTerminal {
  readonly terminalId: string;
  readonly profile: string;

  /** The shell's executable — what tells an idle shell from a program running in it. */
  readonly shell: string;
  readonly cols: number;
  readonly rows: number;
}

/** What `terminal.attached` answers: the screen as it is, and where the live output resumes. */
export interface AttachedTerminal {
  readonly terminalId: string;
  readonly cols: number;
  readonly rows: number;
  readonly snapshot: string;
  readonly seq: number;
}

/** What one terminal's stream says. */
export interface TerminalListener {
  /** Output, in order — what was at or below the last `seq` applied never arrives twice. */
  output(data: string): void;
  titleChanged(title: string, process: string): void;
  exited(exit: TerminalExit): void;

  /** Another window took it (`terminal.detached`). */
  detached(): void;

  /** A command about it was refused — a key sent after another window took it (`TERMINAL_LOCKED`). */
  refused(error: AppError): void;
}

export interface OpenRequest {
  readonly folder: string;
  readonly cols: number;
  readonly rows: number;
  readonly profile?: string;
}

/** The terminals of one socket client (plan 12, B-16). */
export interface TerminalChannel {
  /**
   * Opens a shell. Never sent again by itself: a reconnect lists and reattaches (S-127).
   *
   * @throws {AppError} the refusal — `TERMINAL_DISABLED`, `STEP_UP_REQUIRED`, `TERMINAL_LIMIT_REACHED`…
   *   — or `NETWORK_UNREACHABLE` when the socket is not up
   */
  open(request: OpenRequest): Promise<OpenedTerminal>;

  /**
   * Reattaches to a live terminal — after a reload, a reconnect, or to bring it back from another
   * window. What it said before the answer is the snapshot's: the stream continues after its `seq`.
   */
  attach(terminalId: string): Promise<AttachedTerminal>;

  /** Keystrokes or pasted text — never logged beyond a count (S-36). */
  input(terminalId: string, data: string): boolean;
  resize(terminalId: string, cols: number, rows: number): boolean;
  close(terminalId: string): boolean;

  /**
   * This page stops watching a terminal that keeps running — what closing a folder tab does. With
   * nobody watching, the server ends it once the grace period is over (S-141).
   */
  detach(terminalId: string): boolean;

  /** Hears one terminal's stream. Answers the way to stop. */
  listen(terminalId: string, listener: TerminalListener): () => void;

  /** Told each time the socket is ready — again after a reconnect. Answers the way to stop. */
  onReady(listener: () => void): () => void;

  /** What the server accepts, once it said. */
  limits(): ConnectionLimits | null;

  /** Whether the socket is up — an attach waits for it rather than failing (S-123). */
  isReady(): boolean;
}

/** An answer still owed to a command. */
interface Pending {
  readonly type: 'terminal.opened' | 'terminal.attached';
  resolve(payload: Readonly<Record<string, unknown>>): void;
  reject(error: AppError): void;
}

/** How many commands' ids are remembered to tell whose refusal an `error` is. */
const REMEMBERED_COMMANDS = 256;

const EXIT_REASONS: readonly ExitReason[] = [
  'processExited',
  'closedByUser',
  'idleTimeout',
  'viewerGone',
  'disabled',
  'shutdown',
];

function text(payload: Readonly<Record<string, unknown>>, key: string): string {
  const value = payload[key];
  return typeof value === 'string' ? value : '';
}

function count(payload: Readonly<Record<string, unknown>>, key: string): number {
  const value = payload[key];
  return typeof value === 'number' ? value : 0;
}

function refusalOf(frame: Envelope): AppError {
  const payload = frame.payload ?? {};
  const params = payload['params'];

  return new AppError(
    text(payload, 'code') || 'INTERNAL_ERROR',
    text(payload, 'messageKey') || 'common.error.unexpected',
    frame.traceId ?? frame.id,
    typeof params === 'object' && params !== null ? (params as Record<string, unknown>) : {},
  );
}

function exitOf(payload: Readonly<Record<string, unknown>>): TerminalExit {
  const reason = EXIT_REASONS.find((each) => each === payload['reason']) ?? 'processExited';
  const code = payload['code'];

  return {
    code: typeof code === 'number' ? code : null,
    signal: text(payload, 'signal') || null,
    reason,
  };
}

/**
 * The `terminal.*` frames of one socket client.
 *
 * It owns the bookkeeping of the stream and nothing else: whose answer each ack is (by
 * `correlationId`), whose refusal each `error` is, and the `seq` of each terminal — its own, from 1,
 * never a session's. A frame at or below the last `seq` applied is a repeat and is dropped, which
 * is what keeps a reattach from printing twice what the snapshot already holds (S-153).
 *
 * Nothing of what goes in or out is logged but its size: the keys carry what a person types into
 * `sudo`, and the output what a program prints (plan 12, D-03, S-36).
 */
export function createTerminalChannel(transport: TerminalTransport): TerminalChannel {
  const pending = new Map<string, Pending>();
  const commands = new Map<string, string>();
  const listeners = new Map<string, Set<TerminalListener>>();
  const sequences = new Map<string, number>();
  const readyListeners = new Set<() => void>();
  let ready = false;

  const each = (terminalId: string, call: (listener: TerminalListener) => void): void => {
    for (const listener of listeners.get(terminalId) ?? []) {
      call(listener);
    }
  };

  const remember = (frameId: string, terminalId: string): void => {
    commands.set(frameId, terminalId);

    if (commands.size > REMEMBERED_COMMANDS) {
      commands.delete(String(commands.keys().next().value));
    }
  };

  /** Whether the frame is new for its terminal — and, if so, it is now the last one applied. */
  const fresh = (terminalId: string, seq: number | undefined): boolean => {
    if (seq === undefined) {
      return true;
    }

    if (seq <= (sequences.get(terminalId) ?? 0)) {
      return false;
    }

    sequences.set(terminalId, seq);
    return true;
  };

  const events: Readonly<
    Record<string, (terminalId: string, payload: Record<string, unknown>) => void>
  > = {
    'terminal.output': (terminalId, payload) => {
      const data = text(payload, 'data');
      logger.debug({ op: 'terminal.output', terminalId, bytes: data.length }, 'terminal output');
      each(terminalId, (listener) => listener.output(data));
    },
    'terminal.titleChanged': (terminalId, payload) => {
      each(terminalId, (listener) =>
        listener.titleChanged(text(payload, 'title'), text(payload, 'process')),
      );
    },
    'terminal.exited': (terminalId, payload) => {
      const exit = exitOf(payload);
      logger.debug({ op: 'terminal.exited', terminalId, reason: exit.reason }, 'terminal exited');
      each(terminalId, (listener) => listener.exited(exit));
    },
    'terminal.detached': (terminalId) => {
      logger.debug({ op: 'terminal.detached', terminalId }, 'terminal taken by another window');
      each(terminalId, (listener) => listener.detached());
    },
  };

  const answer = (frame: Envelope): void => {
    const owed = frame.correlationId === undefined ? undefined : pending.get(frame.correlationId);

    if (owed === undefined || owed.type !== frame.type || frame.correlationId === undefined) {
      return;
    }

    pending.delete(frame.correlationId);
    const payload = frame.payload ?? {};

    if (frame.type === 'terminal.attached') {
      // The snapshot holds everything up to its `seq`: the live stream continues after it.
      sequences.set(text(payload, 'terminalId'), count(payload, 'seq'));
    }

    owed.resolve(payload);
  };

  const refuse = (frame: Envelope): void => {
    const id = frame.correlationId;

    if (id === undefined) {
      return;
    }

    const owed = pending.get(id);
    const error = refusalOf(frame);

    if (owed !== undefined) {
      pending.delete(id);
      logger.debug({ op: 'terminal.refused', code: error.code }, 'terminal command refused');
      owed.reject(error);
      return;
    }

    const terminalId = commands.get(id);
    if (terminalId !== undefined) {
      commands.delete(id);
      each(terminalId, (listener) => listener.refused(error));
    }
  };

  transport.observe((frame) => {
    if (frame.type === 'terminal.opened' || frame.type === 'terminal.attached') {
      answer(frame);
      return;
    }

    if (frame.kind === 'error') {
      refuse(frame);
      return;
    }

    const handle = events[frame.type];
    const payload = frame.payload ?? {};
    const terminalId = text(payload, 'terminalId');

    if (handle !== undefined && fresh(terminalId, frame.seq)) {
      handle(terminalId, payload);
    }
  });

  transport.onStatus((status) => {
    const nowReady = status === 'ready';

    if (nowReady === ready) {
      return;
    }

    ready = nowReady;

    if (!ready) {
      // What was owed will never be answered on this socket: whoever asked tries again.
      for (const [id, owed] of pending) {
        pending.delete(id);
        owed.reject(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', id));
      }
      return;
    }

    for (const listener of readyListeners) {
      listener();
    }
  });

  const ask = (
    type: 'terminal.open' | 'terminal.attach',
    answeredBy: Pending['type'],
    payload: Readonly<Record<string, unknown>>,
  ): Promise<Readonly<Record<string, unknown>>> =>
    new Promise((resolve, reject) => {
      const id = transport.issue(type, payload);

      if (id === null) {
        reject(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 'terminal'));
        return;
      }

      pending.set(id, { type: answeredBy, resolve, reject });
    });

  const send = (type: string, terminalId: string, payload: Record<string, unknown>): boolean => {
    const id = transport.issue(type, { terminalId, ...payload });

    if (id !== null) {
      remember(id, terminalId);
    }

    return id !== null;
  };

  return {
    async open(request) {
      logger.debug(
        { op: 'terminal.open', cols: request.cols, rows: request.rows },
        'terminal opening',
      );
      const payload = await ask('terminal.open', 'terminal.opened', {
        folder: request.folder,
        cols: request.cols,
        rows: request.rows,
        ...(request.profile === undefined ? {} : { profile: request.profile }),
      });
      const terminalId = text(payload, 'terminalId');
      sequences.set(terminalId, 0);

      return {
        terminalId,
        profile: text(payload, 'profile'),
        shell: text(payload, 'shell'),
        cols: count(payload, 'cols'),
        rows: count(payload, 'rows'),
      };
    },

    async attach(terminalId) {
      logger.debug({ op: 'terminal.attach', terminalId }, 'terminal attaching');
      const payload = await ask('terminal.attach', 'terminal.attached', { terminalId });

      return {
        terminalId,
        cols: count(payload, 'cols'),
        rows: count(payload, 'rows'),
        snapshot: text(payload, 'snapshot'),
        seq: count(payload, 'seq'),
      };
    },

    input(terminalId, data) {
      logger.debug({ op: 'terminal.input', terminalId, bytes: data.length }, 'terminal input');
      return send('terminal.input', terminalId, { data });
    },

    resize(terminalId, cols, rows) {
      logger.debug({ op: 'terminal.resize', terminalId, cols, rows }, 'terminal resize');
      return send('terminal.resize', terminalId, { cols, rows });
    },

    close(terminalId) {
      logger.debug({ op: 'terminal.close', terminalId }, 'terminal closing');
      return send('terminal.close', terminalId, {});
    },

    detach(terminalId) {
      logger.debug({ op: 'terminal.detach', terminalId }, 'terminal detaching');
      return send('terminal.detach', terminalId, {});
    },

    listen(terminalId, listener) {
      const set = listeners.get(terminalId) ?? new Set<TerminalListener>();
      set.add(listener);
      listeners.set(terminalId, set);

      return () => {
        set.delete(listener);

        if (set.size === 0) {
          listeners.delete(terminalId);
        }
      };
    },

    onReady(listener) {
      readyListeners.add(listener);
      return () => {
        readyListeners.delete(listener);
      };
    },

    limits: () => transport.limits(),
    isReady: () => ready,
  };
}
