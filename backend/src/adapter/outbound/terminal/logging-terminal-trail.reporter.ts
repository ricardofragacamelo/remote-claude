import type { TerminalTrailReporter } from '@application/terminal';
import type { Logger } from '@shared/logging/logger';

/**
 * The terminal's trail failures that nobody waits for, into the log (plan 12, D-03, S-103): a
 * `terminal.closed` the database refused. The process died all the same — this line is what says the
 * trail is missing one.
 */
export function loggingTerminalTrailReporter(logger: Logger): TerminalTrailReporter {
  return {
    closeFailed(error: unknown, terminalId: string): void {
      logger.error(
        {
          op: 'terminal.trail.closed',
          layer: 'adapter',
          module: 'terminal',
          terminalId,
          err: error,
        },
        'the trail could not record a terminal closing — the shell ended all the same',
      );
    },
  };
}
