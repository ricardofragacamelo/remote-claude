import type { Envelope } from '@remote-claude/contracts';

import type { SubscriptionTransport } from '@/shared/api/socket-subscriptions';
import type { ConnectionStatus } from '@/shared/api/ws-client';

const AT = '2026-11-28T12:00:00.000Z';

/**
 * A socket client a test drives: what it sent, and frames it is told arrived — for a subscription
 * outside every session (the log, the trail), which issues, observes and watches the status.
 */
export class FakeSubscriptionTransport implements SubscriptionTransport {
  readonly sent: { type: string; payload: Readonly<Record<string, unknown>>; id: string }[] = [];
  private status: ConnectionStatus = 'idle';
  readonly listeners = new Set<(frame: Envelope) => void>();
  readonly watchers = new Set<(status: ConnectionStatus) => void>();
  private next = 0;

  issue(type: string, payload: Readonly<Record<string, unknown>>): string | null {
    if (this.status !== 'ready') return null;
    this.next += 1;
    const id = `cmd-${String(this.next)}`;
    this.sent.push({ type, payload, id });
    return id;
  }

  command(type: string, payload: Readonly<Record<string, unknown>>): boolean {
    return this.issue(type, payload) !== null;
  }

  observe(listener: (frame: Envelope) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onStatus(watcher: (status: ConnectionStatus) => void): () => void {
    this.watchers.add(watcher);
    watcher(this.status);
    return () => this.watchers.delete(watcher);
  }

  move(status: ConnectionStatus): void {
    this.status = status;
    for (const watcher of [...this.watchers]) watcher(status);
  }

  receive(frame: Readonly<Record<string, unknown>>): void {
    const whole = { v: 1, id: 'srv', kind: 'event', type: 'x', ts: AT, ...frame } as Envelope;
    for (const listener of [...this.listeners]) listener(whole);
  }

  /** The frames of one type it sent, in order. */
  sentOf(type: string) {
    return this.sent.filter((frame) => frame.type === type);
  }
}
