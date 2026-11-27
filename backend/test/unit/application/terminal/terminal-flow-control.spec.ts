import { describe, expect, it } from 'vitest';

import { TerminalFlowControl } from '@application/terminal';
import { TerminalId } from '@domain/terminal';
import { FakePtyPort } from '../../../support/fakes/fake-pty';
import { FakeTerminalBroadcaster } from '../../../support/fakes/fake-terminal-broadcaster';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';

const TERMINAL_ID = TerminalId.create('01ARZ3NDEKTSV4RRFFQ69G5FAV');
const SETTINGS = { highWaterBytes: 1_000, lowWaterBytes: 200, recheckIntervalMs: 100 };

function setUp() {
  const pty = new FakePtyPort();
  const handle = pty.start({
    shell: '/bin/zsh',
    args: [],
    cwd: '/srv',
    cols: 80,
    rows: 24,
    shellIntegration: false,
  });
  const broadcaster = new FakeTerminalBroadcaster();
  const scheduler = new ManualScheduler();
  const flow = new TerminalFlowControl(TERMINAL_ID, handle, broadcaster, scheduler, SETTINGS);

  return { handle: pty.handles[0]!, broadcaster, scheduler, flow };
}

describe('TerminalFlowControl — plan 12, B-08, D-05, S-56', () => {
  it('does nothing while the watcher is below the high mark', () => {
    const { handle, broadcaster, flow } = setUp();
    broadcaster.setBufferedBytes(500);

    flow.afterPublish();

    expect(handle.pauseCalls).toHaveLength(0);
  });

  it('pauses the PTY once the watcher crosses the high mark, once — a flood never pauses twice', () => {
    const { handle, broadcaster, scheduler, flow } = setUp();
    broadcaster.setBufferedBytes(1_001);

    flow.afterPublish();
    flow.afterPublish();
    flow.afterPublish();

    expect(handle.pauseCalls).toHaveLength(1);
    expect(scheduler.delays).toEqual([100]);
  });

  it('resumes once the recheck finds the watcher back below the low mark', () => {
    const { handle, broadcaster, scheduler, flow } = setUp();
    broadcaster.setBufferedBytes(1_001);
    flow.afterPublish();

    broadcaster.setBufferedBytes(199);
    scheduler.fire();

    expect(handle.resumeCalls).toHaveLength(1);
    expect(scheduler.armed).toBe(0);
  });

  it('keeps rechecking, not resuming, while still above the low mark', () => {
    const { handle, broadcaster, scheduler, flow } = setUp();
    broadcaster.setBufferedBytes(1_001);
    flow.afterPublish();

    broadcaster.setBufferedBytes(600);
    scheduler.fire();

    expect(handle.resumeCalls).toHaveLength(0);
    expect(scheduler.delays).toEqual([100, 100]);
  });

  it('stops rechecking once disposed, so a terminal that exited paused leaves nothing ticking', () => {
    const { broadcaster, scheduler, flow } = setUp();
    broadcaster.setBufferedBytes(1_001);
    flow.afterPublish();

    flow.dispose();

    expect(scheduler.armed).toBe(0);
  });
});
