import { describe, expect, it } from 'vitest';

import {
  describedFilter,
  EXPORT_MAX_BYTES,
  EXPORT_MAX_LINES,
  ExportLogsUseCase,
} from '@application/diagnostics';
import { LogTrailUnavailableError, OperatorRequiredError } from '@domain/diagnostics';
import { LogBuffer, LOG_STARTED, OPERATOR, SOMEBODY } from '../../../support/fakes/log-buffer';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhdXRofDQyIn0.c2lnbmF0dXJl';

function setup(maxBytes = 1024 * 1024) {
  const buffer = new LogBuffer({ maxBytes });
  return { buffer, exporting: new ExportLogsUseCase(buffer.reading, buffer.trail, buffer.clock) };
}

describe('the export of the log — plan 18, B-14, D-07', () => {
  it('exports the matching lines, oldest first, redacted, with the period they cover', async () => {
    const { buffer, exporting } = setup();
    buffer.write({ level: 'debug', msg: 'skipped' });
    buffer.write({ level: 'warn', msg: `Bearer ${JWT}` });
    buffer.write({ level: 'error', msg: 'second' });

    const exported = await exporting.execute(OPERATOR, { level: 'warn' });

    expect(exported.lines.map((line) => (JSON.parse(line) as { msg: string }).msg)).toEqual([
      'Bearer [REDACTED]',
      'second',
    ]);
    expect(exported.lines.join('\n')).not.toContain(JWT);
    expect(exported.cut).toBeNull();
    expect(exported.from).toBe(new Date(LOG_STARTED.getTime() + 2).toISOString());
    expect(exported.to).toBe(new Date(LOG_STARTED.getTime() + 3).toISOString());
  });

  it('takes the period of the filter when it has one, and none when nothing matched', async () => {
    const { exporting } = setup();
    const from = new Date('2026-11-28T09:00:00.000Z');

    const filtered = await exporting.execute(OPERATOR, { from });
    const empty = await exporting.execute(OPERATOR, {});

    expect(filtered.from).toBe(from.toISOString());
    expect(empty).toEqual({ lines: [], cut: null, from: null, to: null });
  });

  it('writes the trail before anything, with the filter without its search, and the count — S-48', async () => {
    const { buffer, exporting } = setup();
    buffer.writeMany(3, { module: 'session' });

    await exporting.execute(OPERATOR, {
      module: 'session',
      q: 'LINE',
      from: new Date('2026-11-28T09:00:00.000Z'),
    });

    const [event] = buffer.trailEvents.appended;
    expect(event?.kind).toBe('diagnostics.logsExported');
    expect(event?.userId).toEqual(OPERATOR);
    expect(event?.details).toEqual({
      filter: { module: 'session', from: '2026-11-28T09:00:00.000Z', searched: true },
      count: 3,
      truncated: false,
    });
    expect(JSON.stringify(event?.details)).not.toMatch(/"q"|LINE/);
  });

  it('cuts at the ceiling of lines, saying where — S-47', async () => {
    const { buffer, exporting } = setup(64 * 1024 * 1024);
    buffer.writeMany(EXPORT_MAX_LINES + 3);

    const exported = await exporting.execute(OPERATOR, {});

    expect(exported.lines).toHaveLength(EXPORT_MAX_LINES);
    expect(exported.cut).toEqual({ count: EXPORT_MAX_LINES, limit: EXPORT_MAX_LINES });
    expect(buffer.trailEvents.appended[0]?.details).toMatchObject({
      count: EXPORT_MAX_LINES,
      truncated: true,
    });
  });

  it('cuts at the ceiling of bytes, saying where', async () => {
    const { buffer, exporting } = setup(64 * 1024 * 1024);
    buffer.writeMany(1_500, { padding: 'p'.repeat(8_000) });

    const exported = await exporting.execute(OPERATOR, {});
    const bytes = exported.lines.reduce((total, line) => total + Buffer.byteLength(line) + 1, 0);

    expect(exported.cut).toEqual({ count: exported.lines.length, limit: EXPORT_MAX_BYTES });
    expect(bytes).toBeLessThanOrEqual(EXPORT_MAX_BYTES);
    expect(exported.lines.length).toBeLessThan(1_500);
  });

  it('exports nothing when the trail cannot record it — 503', async () => {
    const { buffer, exporting } = setup();
    buffer.writeMany(2);
    buffer.trailEvents.failure = new Error('database down');

    await expect(exporting.execute(OPERATOR, {})).rejects.toBeInstanceOf(LogTrailUnavailableError);
  });

  it('refuses whoever is not an operator, and writes nothing — S-35', async () => {
    const { buffer, exporting } = setup();

    await expect(exporting.execute(SOMEBODY, {})).rejects.toBeInstanceOf(OperatorRequiredError);
    expect(buffer.trailEvents.kinds).toEqual([]);
  });

  it('describes a filter for the trail without the text of its search', () => {
    expect(describedFilter({ level: 'warn', q: '   ', to: new Date(0) })).toEqual({
      level: 'warn',
      to: '1970-01-01T00:00:00.000Z',
    });
  });
});
