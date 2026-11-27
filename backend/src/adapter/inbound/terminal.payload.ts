import type { Terminal } from '@domain/terminal';

/** One terminal's own fields, the shape `terminal.opened` and `GET /terminals` both carry. */
export interface TerminalPayload {
  readonly terminalId: string;
  readonly folder: string;
  readonly profile: string;
  readonly shell: string;
  readonly cols: number;
  readonly rows: number;
  readonly startedAt: string;
}

/** A terminal, as the wire names its own fields — used by the WS ack and the HTTP listing alike. */
export function toTerminalPayload(terminal: Terminal): TerminalPayload {
  return {
    terminalId: terminal.id.value,
    ...terminal.describe(),
    startedAt: terminal.startedAt.toISOString(),
  };
}
