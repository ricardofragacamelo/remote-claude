import { describe, expect, it } from 'vitest';

import { loggingTerminalTrailReporter } from '@adapter/outbound/terminal/logging-terminal-trail.reporter';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

describe('loggingTerminalTrailReporter — plan 12, B-12, S-103', () => {
  it('logs a closing the trail refused at error, with the terminal and the cause', () => {
    const recording = new RecordingLogger();
    const cause = new Error('database down');

    loggingTerminalTrailReporter(recording.logger).closeFailed(cause, 'term-1');

    expect(recording.withOp('terminal.trail.closed')).toEqual([
      expect.objectContaining({
        level: 'error',
        terminalId: 'term-1',
        err: expect.objectContaining({ message: 'database down' }),
      }),
    ]);
  });
});
