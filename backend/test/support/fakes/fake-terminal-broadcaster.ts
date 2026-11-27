import type { TerminalBroadcastEvent, TerminalBroadcaster } from '@application/terminal';
import type { TerminalId } from '@domain/terminal';

/** A `TerminalBroadcaster` a test can inspect — no connection, no socket behind it. */
export class FakeTerminalBroadcaster implements TerminalBroadcaster {
  readonly published: { terminalId: string; event: TerminalBroadcastEvent }[] = [];
  private readonly sequences = new Map<string, number>();
  private buffered = 0;
  private readonly watchers = new Map<string, string>();

  publish(terminalId: TerminalId, event: TerminalBroadcastEvent): void {
    this.published.push({ terminalId: terminalId.value, event });
    this.sequences.set(terminalId.value, (this.sequences.get(terminalId.value) ?? 0) + 1);
  }

  currentSeq(terminalId: TerminalId): number {
    return this.sequences.get(terminalId.value) ?? 0;
  }

  bufferedBytes(): number {
    return this.buffered;
  }

  watcherOf(terminalId: TerminalId): string | null {
    return this.watchers.get(terminalId.value) ?? null;
  }

  release(terminalId: TerminalId, connectionId: string): void {
    if (this.watchers.get(terminalId.value) === connectionId) {
      this.watchers.delete(terminalId.value);
    }
  }

  /** Makes `connectionId` the one that sees `terminalId` — what the hub's `takeOver` does. */
  setWatcher(terminalId: string, connectionId: string): void {
    this.watchers.set(terminalId, connectionId);
  }

  /** What the next `bufferedBytes()` of any terminal answers — a stand-in for the socket's own. */
  setBufferedBytes(bytes: number): void {
    this.buffered = bytes;
  }
}
