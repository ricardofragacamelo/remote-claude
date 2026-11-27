import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { END_TERMINAL_KILL_AFTER_MS, TerminalEnder } from '@application/terminal';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalBroadcaster } from '../../../support/fakes/fake-terminal-broadcaster';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { aTerminal, TERMINAL_ID } from '../../../support/builders/terminal.builder';

const OWNER = UserId.create('auth|owner');

function aLive() {
  const terminal = aTerminal({ ownerId: OWNER.value });
  terminal.moveTo('running');
  return { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() };
}

describe('TerminalEnder — plan 12, B-11', () => {
  describe('announce', () => {
    it('sets the reason and broadcasts terminal.exited', () => {
      const broadcaster = new FakeTerminalBroadcaster();
      const ender = new TerminalEnder(broadcaster);
      const live = aLive();

      const announced = ender.announce(live, 'viewerGone');

      expect(announced).toBe(true);
      expect(live.terminal.exit).toEqual({ code: null, signal: null, reason: 'viewerGone' });
      expect(broadcaster.published).toEqual([
        {
          terminalId: TERMINAL_ID,
          event: {
            type: 'terminal.exited',
            payload: { terminalId: TERMINAL_ID, code: null, reason: 'viewerGone' },
          },
        },
      ]);
    });

    it('does nothing, and reports it, for a terminal already over — never a second broadcast', () => {
      const broadcaster = new FakeTerminalBroadcaster();
      const ender = new TerminalEnder(broadcaster);
      const live = aLive();
      live.terminal.exitWith({ code: 0, signal: null, reason: 'closedByUser' });

      const announced = ender.announce(live, 'idleTimeout');

      expect(announced).toBe(false);
      expect(live.terminal.exit).toEqual({ code: 0, signal: null, reason: 'closedByUser' });
      expect(broadcaster.published).toHaveLength(0);
    });
  });

  describe('release', () => {
    it('closes the PTY and disposes the mirror, never removing the registry entry itself', () => {
      const ender = new TerminalEnder(new FakeTerminalBroadcaster());
      const live = aLive();

      ender.release(live, END_TERMINAL_KILL_AFTER_MS);

      expect(live.handle.closeCalls).toEqual([END_TERMINAL_KILL_AFTER_MS]);
      expect(live.mirror.disposed).toBe(true);
    });
  });

  describe('end', () => {
    it('does both halves, in order', () => {
      const broadcaster = new FakeTerminalBroadcaster();
      const ender = new TerminalEnder(broadcaster);
      const live = aLive();

      const announced = ender.end(live, 'shutdown', 3_000);

      expect(announced).toBe(true);
      expect(live.terminal.isExited).toBe(true);
      expect(live.handle.closeCalls).toEqual([3_000]);
      expect(live.mirror.disposed).toBe(true);
    });
  });
});
