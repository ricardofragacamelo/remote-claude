import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { InvalidTerminalTransitionError } from '@domain/terminal';
import { aTerminal, STARTED_AT } from '../../../../support/builders/terminal.builder';

const owner = UserId.create('auth|owner');
const stranger = UserId.create('auth|stranger');

describe('Terminal', () => {
  it('opens in `starting`, because the PTY is not up yet', () => {
    const terminal = aTerminal();

    expect(terminal.status).toBe('starting');
    expect(terminal.exit).toBeNull();
    expect(terminal.isExited).toBe(false);
  });

  it('carries the folder, the profile, the shell and the size it was opened with', () => {
    const terminal = aTerminal({ folder: '/srv/other', profile: 'fish', shell: '/usr/bin/fish' });

    expect(terminal.folder.value).toBe('/srv/other');
    expect(terminal.profile).toBe('fish');
    expect(terminal.shell).toBe('/usr/bin/fish');
    expect(terminal.cols).toBe(80);
    expect(terminal.rows).toBe(24);
  });

  it('knows who it belongs to', () => {
    expect(aTerminal().isOwnedBy(owner)).toBe(true);
    expect(aTerminal().isOwnedBy(stranger)).toBe(false);
  });

  describe('moving — S-37', () => {
    it('follows the machine: starting → running → detached → running', () => {
      const terminal = aTerminal();

      terminal.moveTo('running');
      terminal.moveTo('detached');
      terminal.moveTo('running');

      expect(terminal.status).toBe('running');
    });

    it('treats being told the status it already has as nothing at all', () => {
      const terminal = aTerminal();
      terminal.moveTo('running');

      expect(() => {
        terminal.moveTo('running');
      }).not.toThrow();
      expect(terminal.status).toBe('running');
    });

    it('refuses a move the machine does not make — a programming error, INTERNAL_ERROR', () => {
      // `starting` never goes straight to `detached` — nobody attached to lose in the first place.
      expect(() => aTerminal().moveTo('detached')).toThrow(InvalidTerminalTransitionError);

      try {
        aTerminal().moveTo('detached');
      } catch (error) {
        expect((error as InvalidTerminalTransitionError).code).toBe('INTERNAL_ERROR');
      }
    });

    it('refuses any move out of `exited` — it is terminal', () => {
      const terminal = aTerminal();
      terminal.exitWith({ code: 0, signal: null, reason: 'closedByUser' });

      expect(() => terminal.moveTo('running')).toThrow(InvalidTerminalTransitionError);
    });
  });

  describe('exiting', () => {
    it('records why and how it ended', () => {
      const terminal = aTerminal();
      terminal.moveTo('running');

      terminal.exitWith({ code: 1, signal: null, reason: 'processExited' });

      expect(terminal.status).toBe('exited');
      expect(terminal.isExited).toBe(true);
      expect(terminal.exit).toEqual({ code: 1, signal: null, reason: 'processExited' });
    });

    it('is idempotent — the first reason sticks', () => {
      const terminal = aTerminal();
      terminal.exitWith({ code: 0, signal: null, reason: 'closedByUser' });
      terminal.exitWith({ code: null, signal: 'SIGKILL', reason: 'shutdown' });

      expect(terminal.exit).toEqual({ code: 0, signal: null, reason: 'closedByUser' });
    });
  });

  describe('resizing', () => {
    it('reports a change of size', () => {
      const terminal = aTerminal();

      expect(terminal.resize(120, 30)).toBe(true);
      expect(terminal.cols).toBe(120);
      expect(terminal.rows).toBe(30);
    });

    it('reports no change, and no `SIGWINCH` to resend, when the size is the same', () => {
      const terminal = aTerminal({ cols: 80, rows: 24 });

      expect(terminal.resize(80, 24)).toBe(false);
    });
  });

  describe('the detach grace — D-06, B-11', () => {
    it('moves to `detached` and starts the clock there — S-89, S-91', () => {
      const terminal = aTerminal();
      terminal.moveTo('running');

      const at = new Date(STARTED_AT.getTime() + 1_000);
      terminal.detach(at);

      expect(terminal.status).toBe('detached');
      expect(terminal.isDetachedFor(60_000, new Date(at.getTime() + 59_999))).toBe(false);
      expect(terminal.isDetachedFor(60_000, new Date(at.getTime() + 60_000))).toBe(true);
    });

    it('is a no-op from any status but `running` — the first loss of a watcher is the one that counts', () => {
      const terminal = aTerminal();
      terminal.moveTo('running');
      terminal.detach(STARTED_AT);

      // A second disconnect notice landing late must not push the clock forward.
      terminal.detach(new Date(STARTED_AT.getTime() + 1_000));

      expect(terminal.isDetachedFor(1_000, new Date(STARTED_AT.getTime() + 1_000))).toBe(true);
    });

    it('cancels the grace on reattach, from inside or outside the window — S-90, S-99', () => {
      const terminal = aTerminal();
      terminal.moveTo('running');
      terminal.detach(STARTED_AT);

      terminal.reattach();

      expect(terminal.status).toBe('running');
      expect(terminal.isDetachedFor(0, new Date(STARTED_AT.getTime() + 999_999))).toBe(false);
    });

    it('never reports detached-for on a terminal that was never watched to begin with', () => {
      const terminal = aTerminal();
      expect(terminal.isDetachedFor(0, new Date(STARTED_AT.getTime() + 999_999))).toBe(false);
    });
  });

  describe('the idle TTL — D-06, B-11', () => {
    it('is idle once no human input has arrived for the TTL — S-92', () => {
      const terminal = aTerminal();
      terminal.moveTo('running');

      expect(terminal.isIdleFor(1_800_000, new Date(STARTED_AT.getTime() + 1_799_999))).toBe(false);
      expect(terminal.isIdleFor(1_800_000, new Date(STARTED_AT.getTime() + 1_800_000))).toBe(true);
    });

    it('output alone never resets it — only `recordInput` does — S-92', () => {
      const terminal = aTerminal();
      terminal.moveTo('running');

      const input = new Date(STARTED_AT.getTime() + 900_000);
      terminal.recordInput(input);

      expect(terminal.isIdleFor(1_800_000, new Date(input.getTime() + 1_799_999))).toBe(false);
      expect(terminal.isIdleFor(1_800_000, new Date(input.getTime() + 1_800_000))).toBe(true);
    });

    it('never moves backward on an event handled out of order', () => {
      const terminal = aTerminal();
      terminal.moveTo('running');
      const later = new Date(STARTED_AT.getTime() + 10_000);
      terminal.recordInput(later);

      terminal.recordInput(new Date(STARTED_AT.getTime() + 5_000));

      expect(terminal.isIdleFor(10_000, new Date(later.getTime() + 9_999))).toBe(false);
    });

    it('still applies while detached — a forgotten tab is exactly the case it is for', () => {
      const terminal = aTerminal();
      terminal.moveTo('running');
      terminal.detach(STARTED_AT);

      expect(terminal.isIdleFor(1_800_000, new Date(STARTED_AT.getTime() + 1_800_000))).toBe(true);
    });

    it('never applies to a terminal that has not started running, or that already exited', () => {
      const terminal = aTerminal();
      const farFuture = new Date(STARTED_AT.getTime() + 999_999_999);

      expect(terminal.isIdleFor(0, farFuture)).toBe(false);

      terminal.moveTo('running');
      terminal.exitWith({ code: 0, signal: null, reason: 'closedByUser' });
      expect(terminal.isIdleFor(0, farFuture)).toBe(false);
    });
  });
  it('counts the bytes typed and written out, never keeping either — plan 12, B-12, D-03', () => {
    const terminal = aTerminal();

    terminal.recordInput(new Date(terminal.startedAt.getTime() + 1), 3);
    terminal.recordInput(new Date(terminal.startedAt.getTime() + 2));
    terminal.recordOutput(10);
    terminal.recordOutput(5);

    expect(terminal.bytesIn).toBe(3);
    expect(terminal.bytesOut).toBe(15);
  });
});
