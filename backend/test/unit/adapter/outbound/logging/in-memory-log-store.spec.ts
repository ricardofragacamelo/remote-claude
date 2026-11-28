import { describe, expect, it } from 'vitest';

import type { HeldLogLine, LogScan } from '@application/diagnostics';
import {
  InMemoryLogStore,
  LOG_BUFFER_MAX_LINE_BYTES,
  LOG_BUFFER_RESERVE_BYTES,
} from '@adapter/outbound/logging/in-memory-log-store';
import type { LogBufferSettings } from '@adapter/outbound/logging/in-memory-log-store';
import { FixedClock } from '../../../../support/fakes/fixed-clock';

const STARTED = new Date('2026-11-28T10:00:00.000Z');

/** A line of `bytes` bytes, give or take the level's name, as the root logger writes it. */
function line(level: string, n: number, padding = 0): string {
  return `${JSON.stringify({
    level,
    time: new Date(STARTED.getTime() + n).toISOString(),
    service: 'backend',
    msg: `line ${String(n).padStart(6, '0')}`,
    n: String(n).padStart(6, '0'),
    pad: 'p'.repeat(padding),
  })}\n`;
}

const bytesOf = (text: string): number => Buffer.byteLength(text.trimEnd());

function store(settings: Partial<LogBufferSettings> = {}): InMemoryLogStore {
  return new InMemoryLogStore(
    {
      maxBytes: 64 * 1024,
      reserveBytes: 8 * 1024,
      maxLineBytes: 4 * 1024,
      ...settings,
    },
    new FixedClock(STARTED),
  );
}

function seqs(lines: Iterable<HeldLogLine>): number[] {
  return [...lines].map((held) => held.seq);
}

function scan(buffer: InMemoryLogStore, direction: LogScan['direction'], from: number): number[] {
  return seqs(buffer.scan({ direction, from }));
}

describe('the buffer of the log in memory — plan 18, B-09', () => {
  it('numbers the lines, keeps them in order and decodes them on demand', () => {
    const buffer = store();
    buffer.append(line('info', 1));
    buffer.append(line('warn', 2));

    const [first, second] = [...buffer.scan({ direction: 'forward', from: 0 })];

    expect(first?.seq).toBe(1);
    expect(first?.head).toMatchObject({ level: 'info' });
    expect(second?.decode()).toMatchObject({
      level: 'warn',
      msg: 'line 000002',
      fields: { n: '000002' },
    });
    expect(buffer.stats()).toMatchObject({
      enabled: true,
      lines: 2,
      evicted: 0,
      lastSeq: 2,
      startedAt: STARTED,
      oldestAt: new Date(STARTED.getTime() + 1),
    });
    expect(buffer.epoch).toBe(STARTED.getTime().toString(36));
  });

  it('walks both ways, from any line, never including it', () => {
    const buffer = store();
    for (let n = 1; n <= 5; n += 1) buffer.append(line('info', n));

    expect(scan(buffer, 'forward', 0)).toEqual([1, 2, 3, 4, 5]);
    expect(scan(buffer, 'forward', 3)).toEqual([4, 5]);
    expect(scan(buffer, 'forward', 5)).toEqual([]);
    expect(scan(buffer, 'backward', Infinity)).toEqual([5, 4, 3, 2, 1]);
    expect(scan(buffer, 'backward', 3)).toEqual([2, 1]);
    expect(scan(buffer, 'backward', 1)).toEqual([]);
  });

  it('drops the oldest at the ceiling in bytes, counts them, and says what is oldest now — S-17', () => {
    const size = bytesOf(line('debug', 1, 900));
    const buffer = store({ maxBytes: size * 10, reserveBytes: 0 });

    for (let n = 1; n <= 25; n += 1) buffer.append(line('debug', n, 900));

    const stats = buffer.stats();
    expect(stats.lines).toBe(10);
    expect(stats.evicted).toBe(15);
    expect(stats.bytes).toBeLessThanOrEqual(size * 10);
    expect(stats.oldestAt).toEqual(new Date(STARTED.getTime() + 16));
    expect(scan(buffer, 'forward', 0)).toEqual([16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);
  });

  it('keeps the last error through a flood of debug, in the reserve — S-18', () => {
    const size = bytesOf(line('debug', 1, 900));
    const buffer = store({ maxBytes: size * 10, reserveBytes: size * 2 });

    buffer.append(line('error', 1, 900));
    buffer.append(line('warn', 2, 900));
    for (let n = 3; n <= 2_000; n += 1) buffer.append(line('debug', n, 900));

    const held = [...buffer.scan({ direction: 'forward', from: 0 })];
    expect(held.slice(0, 2).map((each) => each.head.level)).toEqual(['error', 'warn']);
    expect(held).toHaveLength(12);
    expect(buffer.stats().oldestAt).toEqual(new Date(STARTED.getTime() + 1));
    expect(scan(buffer, 'backward', Infinity).slice(-3)).toEqual([1991, 2, 1]);
    expect(scan(buffer, 'forward', 1)[0]).toBe(2);
    expect(scan(buffer, 'forward', 2)[0]).toBe(1991);
  });

  it('lets the reserve itself turn over, oldest first, counting what leaves it', () => {
    const size = bytesOf(line('error', 1, 900));
    const buffer = store({ maxBytes: size * 2, reserveBytes: size * 2 });

    for (let n = 1; n <= 6; n += 1) buffer.append(line('error', n, 900));

    expect(scan(buffer, 'forward', 0)).toEqual([3, 4, 5, 6]);
    expect(buffer.stats().evicted).toBe(2);
  });

  it('never moves to the reserve a line bigger than the reserve', () => {
    const buffer = store({ maxBytes: 2_000, reserveBytes: 100 });

    buffer.append(line('error', 1, 1_500));
    buffer.append(line('debug', 2, 1_500));

    expect(scan(buffer, 'forward', 0)).toEqual([2]);
    expect(buffer.stats().evicted).toBe(1);
  });

  it('says how many lines after a cursor left before anybody read them', () => {
    const size = bytesOf(line('debug', 1, 900));
    const buffer = store({ maxBytes: size * 3, reserveBytes: size });

    buffer.append(line('debug', 1, 900));
    buffer.append(line('error', 2, 900));
    for (let n = 3; n <= 8; n += 1) buffer.append(line('debug', n, 900));

    // Held: 2 (reserve), 6, 7, 8. Left: 1, 3, 4, 5.
    expect(scan(buffer, 'forward', 0)).toEqual([2, 6, 7, 8]);
    expect(buffer.lostAfter(0)).toBe(4);
    expect(buffer.lostAfter(1)).toBe(3);
    expect(buffer.lostAfter(2)).toBe(3);
    expect(buffer.lostAfter(4)).toBe(1);
    expect(buffer.lostAfter(5)).toBe(0);
    expect(buffer.lostAfter(8)).toBe(0);
  });

  it('counts every line after a cursor as lost when the ring itself is empty', () => {
    const buffer = store({ maxBytes: 100, reserveBytes: 0 });

    buffer.append(line('debug', 1, 900));
    buffer.append(line('debug', 2, 900));

    expect(buffer.stats().lines).toBe(0);
    expect(buffer.lostAfter(0)).toBe(2);
    expect(scan(buffer, 'forward', 0)).toEqual([]);
    expect(scan(buffer, 'backward', Infinity)).toEqual([]);
  });

  it('walks back into the reserve when the ring is empty', () => {
    const buffer = store({ maxBytes: 100, reserveBytes: 10_000 });

    buffer.append(line('error', 1, 900));

    expect(buffer.stats().lines).toBe(1);
    expect(scan(buffer, 'backward', Infinity)).toEqual([1]);
    expect(scan(buffer, 'forward', 0)).toEqual([1]);
  });

  it('cuts a line over the ceiling per line, saying so, never dropping it — S-19', () => {
    const buffer = store({ maxLineBytes: 1_024 });

    buffer.append(line('info', 1, 5_000));

    const [held] = [...buffer.scan({ direction: 'forward', from: 0 })];
    const record = held?.decode();
    expect(record?.truncated).toBe(true);
    expect(record?.msg).toBe('line 000001');
    expect(buffer.stats().bytes).toBeLessThanOrEqual(1_024);
  });

  it('keeps a line that is not JSON as text, with the time it arrived — S-13', () => {
    const buffer = store();

    buffer.append('not json\n');

    const [held] = [...buffer.scan({ direction: 'forward', from: 0 })];
    expect(held?.decode()).toMatchObject({
      unparsed: true,
      msg: 'not json',
      time: STARTED.toISOString(),
    });
  });

  it('marks the live follow’s own echo', () => {
    const buffer = store();

    buffer.append(JSON.stringify({ level: 'debug', msg: 'sent', op: 'diag.logs.follow' }));
    buffer.append(line('info', 2));

    expect([...buffer.scan({ direction: 'forward', from: 0 })].map((held) => held.echo)).toEqual([
      true,
      false,
    ]);
  });

  it('keeps nothing when switched off — S-20', () => {
    const buffer = store({ maxBytes: 0 });

    buffer.append(line('error', 1));

    expect(buffer.stats()).toMatchObject({
      enabled: false,
      lines: 0,
      bytes: 0,
      lastSeq: 0,
      oldestAt: null,
    });
    expect(scan(buffer, 'forward', 0)).toEqual([]);
    expect(buffer.lostAfter(0)).toBe(0);
  });

  it('pages without a duplicate or a hole while thousands of lines arrive — S-21', () => {
    const size = bytesOf(line('debug', 1, 100));
    const buffer = store({ maxBytes: size * 100_000 });
    for (let n = 1; n <= 500; n += 1) buffer.append(line('debug', n, 100));

    const read: number[] = [];
    let after = 0;
    let written = 500;

    for (let page = 0; page < 200; page += 1) {
      const lines = seqs(buffer.scan({ direction: 'forward', from: after })).slice(0, 50);
      read.push(...lines);
      after = lines.at(-1) ?? after;
      for (let more = 0; more < 25; more += 1) {
        written += 1;
        buffer.append(line('debug', written, 100));
      }
    }

    expect(read).toEqual(Array.from({ length: read.length }, (_unused, index) => index + 1));
    expect(read.length).toBeGreaterThan(5_000);
  });

  it('reaches, in the middle of a walk, a line that arrived during it', () => {
    const buffer = store();
    buffer.append(line('info', 1));

    const walked: number[] = [];
    for (const held of buffer.scan({ direction: 'forward', from: 0 })) {
      walked.push(held.seq);
      if (held.seq < 3) buffer.append(line('info', held.seq + 1));
    }

    expect(walked).toEqual([1, 2, 3]);
  });

  it('answers the same lines for the same cursor while they are held — S-22', () => {
    const buffer = store();
    for (let n = 1; n <= 20; n += 1) buffer.append(line('info', n));

    const once = [...buffer.scan({ direction: 'forward', from: 7 })].map((held) => held.decode());
    buffer.append(line('info', 21));
    const again = [...buffer.scan({ direction: 'forward', from: 7 })]
      .slice(0, once.length)
      .map((held) => held.decode());

    expect(again).toEqual(once);
  });

  it('appends in a time that does not grow with what it holds — S-46', () => {
    const buffer = store({
      maxBytes: 8 * 1024 * 1024,
      reserveBytes: LOG_BUFFER_RESERVE_BYTES,
      maxLineBytes: LOG_BUFFER_MAX_LINE_BYTES,
    });
    const text = line('debug', 1, 200);
    const batch = (): number => {
      const started = performance.now();
      for (let n = 0; n < 10_000; n += 1) buffer.append(text);
      return performance.now() - started;
    };

    batch();
    const early = Math.min(batch(), batch());
    for (let n = 0; n < 7; n += 1) batch();
    const late = Math.min(batch(), batch());

    // 120 000 lines in, the ring long full and turning over on every append: the cost of a batch
    // stays of the same order — a linear append would be hundreds of times slower by now.
    expect(buffer.stats().lastSeq).toBe(120_000);
    expect(buffer.stats().evicted).toBeGreaterThan(0);
    expect(late).toBeLessThan(early * 5 + 50);
  });
});
