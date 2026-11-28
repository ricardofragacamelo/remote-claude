import type { TFunction } from 'i18next';

import type { HelpExtra } from '@/shared/components/HelpPanel';

/**
 * The anchors of the parts of the logs help besides the three fixed ones — what a "learn more"
 * beside the empty and the error states opens (plan 18, B-23).
 */
export const LOGS_HELP = {
  clients: 'logs-clients',
  levels: 'logs-levels',
  trace: 'logs-trace',
  redaction: 'logs-redaction',
  buffer: 'logs-buffer',
  operator: 'logs-operator',
  browser: 'logs-browser',
} as const;

/** Each part: its anchor, its heading's key and its body's key — literals, for the orphan check. */
const PARTS: readonly (readonly [string, string, string])[] = [
  [LOGS_HELP.clients, 'diagnostics.logsHelp.clientsHeading', 'diagnostics.logsHelp.clientsBody'],
  [LOGS_HELP.levels, 'diagnostics.logsHelp.levelsHeading', 'diagnostics.logsHelp.levelsBody'],
  [LOGS_HELP.trace, 'diagnostics.logsHelp.traceHeading', 'diagnostics.logsHelp.traceBody'],
  [
    LOGS_HELP.redaction,
    'diagnostics.logsHelp.redactionHeading',
    'diagnostics.logsHelp.redactionBody',
  ],
  [LOGS_HELP.buffer, 'diagnostics.logsHelp.bufferHeading', 'diagnostics.logsHelp.bufferBody'],
  [LOGS_HELP.operator, 'diagnostics.logsHelp.operatorHeading', 'diagnostics.logsHelp.operatorBody'],
  [LOGS_HELP.browser, 'diagnostics.logsHelp.browserHeading', 'diagnostics.logsHelp.browserBody'],
];

/**
 * The help of the logs screen, written for somebody who never saw the product (plan 18, B-23,
 * S-80): why the log of the web and of the app is not here, the levels and when `debug` is worth
 * it, what a trace is and how to follow a failure from the click to the agent, what the redaction
 * removes and that it never comes back, what the buffer keeps and where the durable record is, who
 * sees what, and the difference between the backend's level and this browser's.
 */
export function logsScreenHelp(t: TFunction): HelpExtra[] {
  return PARTS.map(([id, heading, body]) => ({ id, heading: t(heading), body: t(body) }));
}
