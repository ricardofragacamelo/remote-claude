import { describe, expect, it } from 'vitest';

import {
  DEFAULT_RUNS_KEEP,
  isRunLogName,
  leaving,
  mayLeave,
  retentionNotice,
  truncateLog,
  truncationMark,
} from '@domain/workflow';
import type { RetainedRun, RunStatus } from '@domain/workflow';

const NOW = new Date('2026-12-08T12:00:00.000Z');
const DAY = 86_400_000;

/** A run created [daysAgo] days before now, ended then too unless in course. */
function run(
  id: string,
  daysAgo: number,
  status: RunStatus = 'succeeded',
  origin: 'native' | 'imported' = 'native',
): RetainedRun {
  const at = new Date(NOW.getTime() - daysAgo * DAY);
  return { id, origin, status, createdAt: at, finishedAt: status === 'succeeded' ? at : null };
}

describe('who leaves by runs.keep — plan 33, B-11', () => {
  it('by count, the oldest past the keep leaves — S-46', () => {
    const runs = [run('a', 4), run('b', 3), run('c', 2), run('d', 1)];

    expect(leaving(runs, { kind: 'count', count: 3 }, NOW).map((r) => r.id)).toEqual(['a']);
    expect(leaving(runs, { kind: 'count', count: 4 }, NOW)).toEqual([]);
  });

  it('by days, the one of 31 days leaves and the one of 29 stays — S-47', () => {
    const runs = [run('old', 31), run('young', 29)];

    expect(leaving(runs, { kind: 'days', days: 30 }, NOW).map((r) => r.id)).toEqual(['old']);
  });

  it.each(['running', 'waiting', 'paused', 'queued', 'interrupted'] as const)(
    'a %s run past the keep stays, and none leaves in its place — S-48',
    (status) => {
      const runs = [run('a', 4, status), run('b', 3), run('c', 2), run('d', 1)];

      expect(leaving(runs, { kind: 'count', count: 3 }, NOW)).toEqual([]);
      expect(leaving([run('x', 40, status)], { kind: 'days', days: 30 }, NOW)).toEqual([]);
      expect(mayLeave(run('x', 1, status))).toBe(false);
    },
  );

  it('an imported run may always leave: it never runs — D-30', () => {
    expect(mayLeave(run('i', 1, 'running', 'imported'))).toBe(true);
    expect(DEFAULT_RUNS_KEEP).toEqual({ kind: 'count', count: 50 });
  });

  it('the same instant chooses the same runs, by id when two were created together', () => {
    const runs = [run('b', 2), run('a', 2), run('c', 1)];

    expect(leaving(runs, { kind: 'count', count: 2 }, NOW).map((r) => r.id)).toEqual(['a']);
  });
});

describe('when a run is told it is leaving — S-52, D-09', () => {
  it('by days, says when, within the last seven days only', () => {
    const keep = { kind: 'days', days: 30 } as const;
    const soon = run('soon', 25);
    const later = run('later', 10);

    expect(retentionNotice(soon, [soon, later], keep, NOW)).toEqual({
      leavesAt: new Date(soon.createdAt.getTime() + 30 * DAY),
      leavesWithNextRun: false,
    });
    expect(retentionNotice(later, [soon, later], keep, NOW)).toBeNull();
  });

  it('by count, the oldest of a native group at its ceiling leaves with the next run', () => {
    const keep = { kind: 'count', count: 3 } as const;
    const runs = [run('a', 3), run('b', 2), run('c', 1)];

    expect(retentionNotice(runs[0] as RetainedRun, runs, keep, NOW)).toEqual({
      leavesAt: null,
      leavesWithNextRun: true,
    });
    expect(retentionNotice(runs[1] as RetainedRun, runs, keep, NOW)).toBeNull();
    expect(retentionNotice(runs[0] as RetainedRun, runs.slice(0, 2), keep, NOW)).toBeNull();
  });

  it('never for a run in course, nor by count for an imported one', () => {
    const keep = { kind: 'count', count: 1 } as const;
    const running = run('r', 3, 'running');
    const imported = run('i', 3, 'succeeded', 'imported');

    expect(retentionNotice(running, [running], keep, NOW)).toBeNull();
    expect(retentionNotice(imported, [imported], keep, NOW)).toBeNull();
  });
});

describe('the logs of a run — D-29', () => {
  it('names a log as plan 34 does, and nothing that leaves a folder', () => {
    expect(isRunLogName('check-3-1')).toBe(true);
    expect(isRunLogName('diag_2')).toBe(true);
    for (const name of ['', '../x', 'a/b', '.hidden', '-x', 'a b', 'x'.repeat(129)]) {
      expect(isRunLogName(name)).toBe(false);
    }
  });

  it('keeps a log within the ceiling as it is, and cuts one above it keeping start and end', () => {
    const fits = new TextEncoder().encode('short');
    expect(truncateLog(fits, 5)).toEqual({ bytes: fits, truncated: false });

    const big = new TextEncoder().encode(`${'A'.repeat(500)}${'M'.repeat(1000)}${'Z'.repeat(500)}`);
    const kept = truncateLog(big, 200);
    const text = new TextDecoder().decode(kept.bytes);

    expect(kept.truncated).toBe(true);
    expect(kept.bytes.byteLength).toBeLessThanOrEqual(200);
    expect(text.startsWith('A')).toBe(true);
    expect(text.endsWith('Z')).toBe(true);
    expect(text).toContain('bytes omitted]');
    expect(truncationMark(3)).toContain('3 bytes omitted');
  });
});
