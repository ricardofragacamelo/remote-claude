import { describe, expect, it } from 'vitest';

import {
  InMemoryLogStore,
  LOG_BUFFER_MAX_LINE_BYTES,
  LOG_BUFFER_RESERVE_BYTES,
} from '@adapter/outbound/logging/in-memory-log-store';
import { LogTee } from '@infra/logging/log-tee';
import { createRootLogger } from '@shared/logging/logger';
import { runWithTrace } from '@shared/logging/trace-context';
import { SystemClock } from '@shared/time/system-clock';

/** Stdout, as a list of what was written to it. */
function recordingStdout() {
  const written: string[] = [];
  return { written, write: (line: string) => written.push(line) };
}

function storeOf(maxBytes: number): InMemoryLogStore {
  return new InMemoryLogStore(
    { maxBytes, reserveBytes: LOG_BUFFER_RESERVE_BYTES, maxLineBytes: LOG_BUFFER_MAX_LINE_BYTES },
    new SystemClock(),
  );
}

/**
 * The tee with the real root logger and the real buffer — plan 18, B-10, S-23: whatever the buffer
 * does with a line, stdout gets exactly what it got before, in the same order.
 */
describe('the tee of the root logger — plan 18, S-23', () => {
  it.each([
    ['holding everything', 32 * 1024 * 1024],
    ['turning over on every line', 2 * 1024],
    ['switched off', 0],
  ])('leaves stdout exactly as it was with the buffer %s', (_case, maxBytes) => {
    const alone = recordingStdout();
    const teed = recordingStdout();
    const store = storeOf(maxBytes);
    const reference = createRootLogger({ level: 'trace', service: 'backend' }, alone);
    const logger = createRootLogger(
      { level: 'trace', service: 'backend' },
      new LogTee(teed, store),
    );

    const script = (log: typeof logger): void => {
      for (let n = 0; n < 200; n += 1) {
        runWithTrace({ traceId: `t-${String(n % 7)}` }, () => {
          log.debug(
            { op: 'http.request', payload: { n, big: 'x'.repeat(n * 40) } },
            'http request',
          );
          log.warn({ op: 'engine.output', authorization: 'Bearer a.b.c' }, `line ${String(n)}`);
        });
      }
    };
    script(reference);
    script(logger);

    const withoutTime = (lines: readonly string[]) =>
      lines.map((line) => line.replace(/"time":"[^"]+"/, '"time":"-"'));
    expect(withoutTime(teed.written)).toEqual(withoutTime(alone.written));
    expect(teed.written).toHaveLength(400);
  });

  it('holds the very lines stdout got, already redacted by the logger', () => {
    const stdout = recordingStdout();
    const store = storeOf(32 * 1024 * 1024);
    const logger = createRootLogger(
      { level: 'info', service: 'backend' },
      new LogTee(stdout, store),
    );

    logger.info({ op: 'a', req: { headers: { authorization: 'Bearer secret' } } }, 'first');
    logger.error({ op: 'b' }, 'second');

    const held = [...store.scan({ direction: 'forward', from: 0 })].map((line) => line.decode());
    expect(held.map((record) => record.msg)).toEqual(['first', 'second']);
    expect(stdout.written.map((line) => (JSON.parse(line) as { msg: string }).msg)).toEqual([
      'first',
      'second',
    ]);
    expect(JSON.stringify(held)).not.toContain('Bearer secret');
  });
});
