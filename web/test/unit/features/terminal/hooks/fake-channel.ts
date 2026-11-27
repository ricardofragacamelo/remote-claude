import { AppError } from '@/shared/api/errors';
import type {
  AttachedTerminal,
  OpenedTerminal,
  OpenRequest,
  TerminalChannel,
  TerminalListener,
} from '@/features/terminal/services/terminal-channel.service';

/** A channel the test answers by hand. */
export class FakeChannel implements TerminalChannel {
  readonly opens: {
    request: OpenRequest;
    resolve(value: OpenedTerminal): void;
    reject(error: AppError): void;
  }[] = [];
  readonly attaches: {
    terminalId: string;
    resolve(value: AttachedTerminal): void;
    reject(error: AppError): void;
  }[] = [];
  readonly inputs: [string, string][] = [];
  readonly resizes: [string, number, number][] = [];
  readonly closes: string[] = [];
  readonly detaches: string[] = [];
  readonly listeners = new Map<string, TerminalListener>();
  readonly readyListeners = new Set<() => void>();
  ready = true;

  open(request: OpenRequest): Promise<OpenedTerminal> {
    return new Promise((resolve, reject) => {
      this.opens.push({ request, resolve, reject });
    });
  }

  attach(terminalId: string): Promise<AttachedTerminal> {
    return new Promise((resolve, reject) => {
      this.attaches.push({ terminalId, resolve, reject });
    });
  }

  input(terminalId: string, data: string): boolean {
    this.inputs.push([terminalId, data]);
    return true;
  }

  resize(terminalId: string, cols: number, rows: number): boolean {
    this.resizes.push([terminalId, cols, rows]);
    return true;
  }

  close(terminalId: string): boolean {
    this.closes.push(terminalId);
    return true;
  }

  detach(terminalId: string): boolean {
    this.detaches.push(terminalId);
    return true;
  }

  listen(terminalId: string, listener: TerminalListener): () => void {
    this.listeners.set(terminalId, listener);
    return () => {
      this.listeners.delete(terminalId);
    };
  }

  onReady(listener: () => void): () => void {
    this.readyListeners.add(listener);
    return () => {
      this.readyListeners.delete(listener);
    };
  }

  limits() {
    return null;
  }

  isReady(): boolean {
    return this.ready;
  }

  /** The socket came (back) up. */
  up(): void {
    this.ready = true;
    for (const listener of this.readyListeners) listener();
  }

  listener(terminalId: string): TerminalListener {
    const listener = this.listeners.get(terminalId);
    if (listener === undefined) throw new Error(`nobody listens to ${terminalId}`);
    return listener;
  }
}

/** An error as the server refuses. */
export function refusal(code: string, params: Record<string, unknown> = {}): AppError {
  return new AppError(code, `terminal.error.${code}`, 'trace', params);
}

/** A scheduler the test fires by hand. */
export function manualClock() {
  const pending: { body: () => void; delay: number; cancelled: boolean }[] = [];
  return {
    pending,
    schedule: (body: () => void, delay: number) => {
      const entry = { body, delay, cancelled: false };
      pending.push(entry);
      return () => {
        entry.cancelled = true;
      };
    },
    /** Fires everything due, in order. */
    flush() {
      while (pending.length > 0) {
        const next = pending.shift();
        if (next !== undefined && !next.cancelled) next.body();
      }
    },
  };
}
