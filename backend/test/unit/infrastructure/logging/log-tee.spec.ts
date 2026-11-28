import { describe, expect, it } from 'vitest';

import type { LogStore } from '@application/diagnostics';
import { LogTee } from '@infra/logging/log-tee';
import { createRootLogger } from '@shared/logging/logger';

function recordingOutput() {
  const written: string[] = [];
  return { written, write: (line: string) => written.push(line) };
}

function store(append: (line: string) => void): LogStore {
  return {
    epoch: 'e1',
    append,
    scan: () => [],
    lostAfter: () => 0,
    stats: () => ({
      enabled: true,
      bytes: 0,
      lines: 0,
      oldestAt: null,
      startedAt: new Date(0),
      evicted: 0,
      lastSeq: 0,
    }),
  };
}

describe('the tee of the logger — plan 18, B-10', () => {
  it('writes every line to the output first, and the very same line to the buffer', () => {
    const output = recordingOutput();
    const kept: string[] = [];
    const logger = createRootLogger(
      { level: 'debug', service: 'backend' },
      new LogTee(
        output,
        store((line) => kept.push(line)),
      ),
    );

    logger.info({ op: 'a' }, 'one');
    logger.debug({ op: 'b' }, 'two');

    expect(output.written).toHaveLength(2);
    expect(kept).toEqual(output.written);
  });

  it('never lets the buffer bring down the logger or the caller, and counts it — S-24', () => {
    const output = recordingOutput();
    const tee = new LogTee(
      output,
      store(() => {
        throw new Error('buffer broke');
      }),
    );
    const logger = createRootLogger({ level: 'info', service: 'backend' }, tee);

    expect(() => {
      logger.info('still written');
      logger.error('this one too');
    }).not.toThrow();
    expect(output.written).toHaveLength(2);
    expect(tee.failures).toBe(2);
  });
});
