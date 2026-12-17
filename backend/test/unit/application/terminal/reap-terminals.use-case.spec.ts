import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { ReapTerminalsUseCase, TerminalEnder, TerminalRegistry } from '@application/terminal';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalBroadcaster } from '../../../support/fakes/fake-terminal-broadcaster';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { aTerminal, STARTED_AT } from '../../../support/builders/terminal.builder';

const OWNER = UserId.create('auth|owner');
const GRACE_MS = 60_000;
const IDLE_MS = 1_800_000;

function setUp(now: Date) {
  const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
  const broadcaster = new FakeTerminalBroadcaster();
  const ender = new TerminalEnder(broadcaster);
  const clock = new FixedClock(now);
  const deadlines = { detachGraceMs: GRACE_MS, idleTtlMs: IDLE_MS };
  const useCase = new ReapTerminalsUseCase(registry, ender, clock, deadlines);
  return { registry, broadcaster, clock, useCase, deadlines };
}

function add(registry: TerminalRegistry) {
  const terminal = aTerminal({ ownerId: OWNER.value });
  terminal.moveTo('running');
  registry.add({ terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() }, OWNER);
  return terminal;
}

describe('ReapTerminalsUseCase — plan 12, B-11', () => {
  it('ends a terminal detached past the grace with viewerGone — S-89', () => {
    const now = new Date(STARTED_AT.getTime() + GRACE_MS);
    const { registry, useCase } = setUp(now);
    const terminal = add(registry);
    terminal.detach(STARTED_AT);

    const result = useCase.execute();

    expect(result.viewerGone).toEqual([terminal.id]);
    expect(result.idleTimeout).toEqual([]);
    expect(terminal.exit?.reason).toBe('viewerGone');
  });

  it('leaves a terminal detached inside the grace alone — S-90, S-91 (boundary)', () => {
    const now = new Date(STARTED_AT.getTime() + GRACE_MS - 1);
    const { registry, useCase } = setUp(now);
    const terminal = add(registry);
    terminal.detach(STARTED_AT);

    const result = useCase.execute();

    expect(result.viewerGone).toEqual([]);
    expect(terminal.isExited).toBe(false);
  });

  it('never reaps a terminal somebody reattached to before the grace ran out — S-90, S-99', () => {
    const now = new Date(STARTED_AT.getTime() + GRACE_MS + 1);
    const { registry, useCase } = setUp(now);
    const terminal = add(registry);
    terminal.detach(STARTED_AT);
    terminal.reattach();

    const result = useCase.execute();

    expect(result.viewerGone).toEqual([]);
    expect(terminal.isExited).toBe(false);
  });

  it('ends an idle terminal with idleTimeout, watched or not — S-92', () => {
    const now = new Date(STARTED_AT.getTime() + IDLE_MS);
    const { registry, useCase } = setUp(now);
    const terminal = add(registry);

    const result = useCase.execute();

    expect(result.idleTimeout).toEqual([terminal.id]);
    expect(terminal.exit?.reason).toBe('idleTimeout');
  });

  it('a human keystroke resets the idle clock — S-92', () => {
    const now = new Date(STARTED_AT.getTime() + IDLE_MS);
    const { registry, useCase } = setUp(now);
    const terminal = add(registry);
    terminal.recordInput(new Date(STARTED_AT.getTime() + IDLE_MS - 1));

    const result = useCase.execute();

    expect(result.idleTimeout).toEqual([]);
    expect(terminal.isExited).toBe(false);
  });

  it('prefers the detach-grace reason over idle when both are due in the same pass', () => {
    const now = new Date(STARTED_AT.getTime() + IDLE_MS);
    const { registry, useCase } = setUp(now);
    const terminal = add(registry);
    terminal.detach(STARTED_AT);

    const result = useCase.execute();

    expect(result.viewerGone).toEqual([terminal.id]);
    expect(result.idleTimeout).toEqual([]);
  });

  it('removes an already-exited entry from the registry, one pass after it ended', () => {
    const now = new Date(STARTED_AT.getTime() + GRACE_MS);
    const { registry, useCase } = setUp(now);
    const terminal = add(registry);
    terminal.exitWith({ code: 0, signal: null, reason: 'closedByUser' });

    const result = useCase.execute();

    expect(result.removed).toEqual([terminal.id]);
    expect(registry.find(terminal.id)).toBeNull();
  });

  it('does not remove a terminal ended by this very pass — one more pass first, for S-75', () => {
    const now = new Date(STARTED_AT.getTime() + GRACE_MS);
    const { registry, useCase } = setUp(now);
    const terminal = add(registry);
    terminal.detach(STARTED_AT);

    const first = useCase.execute();
    expect(first.removed).toEqual([]);
    expect(registry.find(terminal.id)).not.toBeNull();

    const second = useCase.execute();
    expect(second.removed).toEqual([terminal.id]);
  });

  it('leaves an untouched, running, recently-active terminal alone', () => {
    const now = new Date(STARTED_AT.getTime() + 1_000);
    const { registry, useCase } = setUp(now);
    const terminal = add(registry);

    const result = useCase.execute();

    expect(result).toEqual({ viewerGone: [], idleTimeout: [], removed: [] });
    expect(terminal.isExited).toBe(false);
  });

  it('reads the grace and the idle TTL in force on every pass — ADR-033, S-72', () => {
    const now = new Date(STARTED_AT.getTime() + GRACE_MS - 1);
    const { registry, useCase, deadlines } = setUp(now);
    const detached = add(registry);
    detached.detach(STARTED_AT);

    expect(useCase.execute().viewerGone).toEqual([]);

    deadlines.detachGraceMs = GRACE_MS / 2;

    expect(useCase.execute().viewerGone).toEqual([detached.id]);
  });

  it('reads the idle TTL in force on every pass — ADR-033', () => {
    const now = new Date(STARTED_AT.getTime() + IDLE_MS / 2);
    const { registry, useCase, deadlines } = setUp(now);
    const idle = add(registry);

    expect(useCase.execute().idleTimeout).toEqual([]);

    deadlines.idleTtlMs = IDLE_MS / 2;

    expect(useCase.execute().idleTimeout).toEqual([idle.id]);
  });
});
