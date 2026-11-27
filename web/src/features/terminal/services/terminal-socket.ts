import { wsClient } from '@/shared/api/ws';
import { createTerminalChannel } from './terminal-channel.service';
import type { TerminalChannel } from './terminal-channel.service';

let channel: TerminalChannel | null = null;

/** The terminals of the app's one socket client — made on the first ask. */
export function terminalChannel(): TerminalChannel {
  channel ??= createTerminalChannel(wsClient);
  return channel;
}

/** Stands another channel in — what a test does, or `null` to make it again from the socket. */
export function setTerminalChannel(next: TerminalChannel | null): void {
  channel = next;
}
