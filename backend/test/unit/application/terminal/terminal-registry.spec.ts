import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { TerminalId, TerminalLimitReachedError, TerminalNotFoundError } from '@domain/terminal';
import { TerminalRegistry } from '@application/terminal';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { aTerminal, TERMINAL_ID } from '../../../support/builders/terminal.builder';

const OWNER = UserId.create('auth|owner');
const OTHER = UserId.create('auth|other');
const OTHER_TERMINAL_ID = '01J0TRM789ABCDEFGHJKMNPQRT';

function aRegistry(limits = { maxPerUser: 5, maxConcurrent: 20 }): TerminalRegistry {
  return new TerminalRegistry(limits);
}

describe('TerminalRegistry — plan 12, F1 · B-09', () => {
  it('says the installation’s ceiling, for the health of plan 18 (B-27)', () => {
    expect(aRegistry({ maxPerUser: 2, maxConcurrent: 7 }).ceiling).toBe(7);
  });

  it('starts with nothing reserved or live', () => {
    const registry = aRegistry();

    expect(registry.countFor(OWNER)).toBe(0);
    expect(registry.countTotal).toBe(0);
  });

  it('reserve takes a slot of both ceilings before anything is spawned — S-76', () => {
    const registry = aRegistry();

    registry.reserve(OWNER);

    expect(registry.countFor(OWNER)).toBe(1);
    expect(registry.countTotal).toBe(1);
  });

  it("refuses a reservation past the caller's own ceiling, naming it — S-38", () => {
    const registry = aRegistry({ maxPerUser: 1, maxConcurrent: 20 });
    registry.reserve(OWNER);

    expect.assertions(2);
    try {
      registry.reserve(OWNER);
    } catch (error) {
      expect(error).toBeInstanceOf(TerminalLimitReachedError);
      expect((error as TerminalLimitReachedError).limit).toBe(1);
    }
  });

  it("another user's reservations count toward the installation ceiling, never mine — S-39", () => {
    const registry = aRegistry({ maxPerUser: 5, maxConcurrent: 1 });
    registry.reserve(OTHER);

    expect(registry.countFor(OWNER)).toBe(0);
    expect(() => registry.reserve(OWNER)).toThrow(TerminalLimitReachedError);
  });

  it('release gives a reservation back', () => {
    const registry = aRegistry();
    registry.reserve(OWNER);

    registry.release(OWNER);

    expect(registry.countFor(OWNER)).toBe(0);
    expect(registry.countTotal).toBe(0);
  });

  it('release of a double reservation leaves one behind', () => {
    const registry = aRegistry();
    registry.reserve(OWNER);
    registry.reserve(OWNER);

    registry.release(OWNER);

    expect(registry.countFor(OWNER)).toBe(1);
  });

  it('release never takes a count below zero', () => {
    const registry = aRegistry();

    registry.release(OWNER);

    expect(registry.countFor(OWNER)).toBe(0);
    expect(registry.countTotal).toBe(0);
  });

  it('add consumes the reservation and puts the terminal among the live ones', () => {
    const registry = aRegistry();
    registry.reserve(OWNER);
    const terminal = aTerminal();
    const handle = new FakePtyHandle();

    registry.add({ terminal, handle, mirror: new FakeTerminalMirror() }, OWNER);

    expect(registry.countFor(OWNER)).toBe(1);
    expect(registry.find(terminal.id)?.terminal).toBe(terminal);
  });

  it('an exited terminal stops counting against either ceiling, though it stays in the registry', () => {
    const registry = aRegistry({ maxPerUser: 1, maxConcurrent: 1 });
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    expect(() => registry.reserve(OWNER)).toThrow(TerminalLimitReachedError);

    terminal.exitWith({ code: 0, signal: null, reason: 'closedByUser' });

    expect(registry.countFor(OWNER)).toBe(0);
    expect(registry.countTotal).toBe(0);
    expect(() => registry.reserve(OWNER)).not.toThrow();
    expect(registry.find(terminal.id)).not.toBeNull(); // still there, for an idempotent close (S-75)
  });

  it('find answers null for an id nothing holds', () => {
    const registry = aRegistry();

    expect(registry.find(TerminalId.create(TERMINAL_ID))).toBeNull();
  });

  it('require throws TerminalNotFoundError for an id nothing holds', () => {
    const registry = aRegistry();

    expect(() => registry.require(TerminalId.create(TERMINAL_ID), OWNER)).toThrow(
      TerminalNotFoundError,
    );
  });

  it("require throws TerminalNotFoundError for somebody else's terminal, never forbidden", () => {
    const registry = aRegistry();
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    expect(() => registry.require(terminal.id, OTHER)).toThrow(TerminalNotFoundError);
  });

  it('require answers the entry for its own owner', () => {
    const registry = aRegistry();
    const terminal = aTerminal({ ownerId: OWNER.value });
    const handle = new FakePtyHandle();
    registry.add({ terminal, handle, mirror: new FakeTerminalMirror() }, OWNER);

    const entry = registry.require(terminal.id, OWNER);

    expect(entry.handle).toBe(handle);
  });

  it('requireLive throws TerminalNotFoundError once the terminal has exited — S-72', () => {
    const registry = aRegistry();
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    terminal.exitWith({ code: 0, signal: null, reason: 'processExited' });

    expect(() => registry.requireLive(terminal.id, OWNER)).toThrow(TerminalNotFoundError);
  });

  it('requireLive answers the entry while it is still running', () => {
    const registry = aRegistry();
    const terminal = aTerminal({ ownerId: OWNER.value });
    const handle = new FakePtyHandle();
    registry.add({ terminal, handle, mirror: new FakeTerminalMirror() }, OWNER);

    expect(registry.requireLive(terminal.id, OWNER).handle).toBe(handle);
  });

  it('remove forgets the entry; removing one not there is a no-op', () => {
    const registry = aRegistry();
    const terminal = aTerminal();
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    registry.remove(terminal.id);

    expect(registry.find(terminal.id)).toBeNull();
    expect(() => registry.remove(terminal.id)).not.toThrow();
  });

  it('all lists every live terminal', () => {
    const registry = aRegistry();
    const first = aTerminal({ id: TERMINAL_ID, ownerId: OWNER.value });
    const second = aTerminal({ id: OTHER_TERMINAL_ID, ownerId: OTHER.value });
    registry.add(
      { terminal: first, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    registry.add(
      { terminal: second, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OTHER,
    );

    expect(
      registry
        .all()
        .map((entry) => entry.terminal.id.value)
        .sort(),
    ).toEqual([TERMINAL_ID, OTHER_TERMINAL_ID].sort());
  });
});
