import { describe, expect, it } from 'vitest';

import { exitCodeOf, OutcomeTracker } from '@adapter/outbound/engines/claude/outcome-tracker';
import type { ToolOutcomeReport } from '@application/session';
import type { CanonicalTool } from '@domain/engine';
import { SessionId } from '@domain/session';

const sessionId = SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ');
const tool = { kind: 'shell' } as CanonicalTool;

function tracker(): {
  tracker: OutcomeTracker;
  reports: ToolOutcomeReport[];
  tick: (ms: number) => void;
} {
  const reports: ToolOutcomeReport[] = [];
  let now = new Date('2026-12-05T10:00:00.000Z').getTime();
  return {
    reports,
    tick: (ms) => {
      now += ms;
    },
    tracker: new OutcomeTracker(
      sessionId,
      {
        record: (report) => {
          reports.push(report);
          return Promise.resolve();
        },
      },
      () => new Date(now),
    ),
  };
}

const open = (t: OutcomeTracker, id = 'tu-1'): void => {
  t.opened(id, { toolName: 'Bash', tool, promptId: 'p-1' });
};

/** How Claude's hooks become the canonical outcome — plan 14, B-08, D-16. */
describe('OutcomeTracker', () => {
  it('PostToolUse is succeeded, with the duration the CLI measured — S-06', async () => {
    const { tracker: t, reports } = tracker();
    open(t);

    await t.succeeded({ tool_use_id: 'tu-1', duration_ms: 65 }, undefined);

    expect(reports).toEqual([
      expect.objectContaining({
        toolUseId: 'tu-1',
        toolName: 'Bash',
        promptId: 'p-1',
        status: 'succeeded',
        durationMs: 65,
        exitCode: null,
      }),
    ]);
  });

  it('PostToolUseFailure is failed, the exit code read from the prefix and the text thrown away — S-07, S-09', async () => {
    const { tracker: t, reports } = tracker();
    open(t);

    await t.failed(
      { duration_ms: 12, is_interrupt: false, error: 'Exit code 3\nsecret=s3cr3t' },
      'tu-1',
    );

    expect(reports[0]).toMatchObject({ status: 'failed', durationMs: 12, exitCode: 3 });
    expect(JSON.stringify(reports)).not.toContain('s3cr3t');
  });

  it('is_interrupt is interrupted, apart from failed — S-08', async () => {
    const { tracker: t, reports } = tracker();
    open(t);

    await t.failed({ tool_use_id: 'tu-1', is_interrupt: true }, undefined);

    expect(reports[0]?.status).toBe('interrupted');
  });

  it('a missing duration is null and zero is zero — S-17', async () => {
    const { tracker: t, reports } = tracker();
    open(t, 'a');
    open(t, 'b');

    await t.succeeded({ tool_use_id: 'a' }, undefined);
    await t.succeeded({ tool_use_id: 'b', duration_ms: 0 }, undefined);

    expect(reports.map((report) => report.durationMs)).toEqual([null, 0]);
  });

  it("the project's own deny, from the stream, is refused — S-19", async () => {
    const { tracker: t, reports } = tracker();
    open(t);

    await t.refused('tu-1');

    expect(reports[0]).toMatchObject({ status: 'refused', durationMs: null, exitCode: null });
  });

  it('a denial by canUseTool ends the invocation with no outcome at all — D-16', async () => {
    const { tracker: t, reports } = tracker();
    open(t);

    t.asking('tu-1', true);
    t.denied('tu-1');
    await t.interrupted();
    await t.succeeded({ tool_use_id: 'tu-1' }, undefined);

    expect(reports).toEqual([]);
  });

  it('an interruption ends what was authorised and running, never what waits on a question — D-16', async () => {
    const { tracker: t, reports, tick } = tracker();
    open(t, 'running');
    open(t, 'asking');
    t.asking('asking', true);
    open(t, 'answered');
    t.asking('answered', true);
    t.asking('answered', false);

    tick(4_000);
    await t.interrupted();

    expect(reports.map((report) => [report.toolUseId, report.status, report.durationMs])).toEqual([
      ['running', 'interrupted', 4_000],
      ['answered', 'interrupted', 4_000],
    ]);
  });

  it('reports an outcome once, and nothing for a call the trail never recorded — S-12', async () => {
    const { tracker: t, reports } = tracker();
    open(t);

    await t.succeeded({ tool_use_id: 'tu-1' }, undefined);
    await t.succeeded({ tool_use_id: 'tu-1' }, undefined);
    await t.failed({ tool_use_id: 'never-recorded' }, undefined);
    await t.refused(undefined);
    t.asking(null, true);
    t.denied(null);

    expect(reports).toHaveLength(1);
  });

  it('forgets every invocation when the session ends: they read "did not finish"', async () => {
    const { tracker: t, reports } = tracker();
    open(t);

    t.forget();
    await t.interrupted();

    expect(reports).toEqual([]);
  });
});

describe('exitCodeOf', () => {
  it.each([
    ['Exit code 1', 1],
    ['Exit code 127\nsh: x: not found', 127],
    ['File does not exist.', null],
    ['exit code 1', null],
    ['Exit code 1abc', null],
    [undefined, null],
    [42, null],
  ])('%j → %j — never a number made up (S-09)', (error, code) => {
    expect(exitCodeOf(error)).toBe(code);
  });
});
