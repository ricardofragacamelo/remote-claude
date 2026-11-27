import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { EndTerminalsForUserUseCase, TerminalEnder, TerminalRegistry } from '@application/terminal';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalBroadcaster } from '../../../support/fakes/fake-terminal-broadcaster';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { aTerminal } from '../../../support/builders/terminal.builder';

const REVOKED = UserId.create('auth|revoked');
const OTHER = UserId.create('auth|other');

function setUp() {
  const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
  const broadcaster = new FakeTerminalBroadcaster();
  const ender = new TerminalEnder(broadcaster);
  const useCase = new EndTerminalsForUserUseCase(registry, ender);
  return { registry, broadcaster, useCase };
}

describe('EndTerminalsForUserUseCase — plan 12, D-08, B-11, S-06', () => {
  it('ends every live terminal of the revoked user, and tells whoever watches it why', () => {
    const { registry, broadcaster, useCase } = setUp();
    const mine = aTerminal({ id: '01J0TRM789ABCDEFGHJKMNPQAA', ownerId: REVOKED.value });
    mine.moveTo('running');
    registry.add(
      { terminal: mine, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      REVOKED,
    );

    const ended = useCase.execute(REVOKED);

    expect(ended).toBe(1);
    expect(mine.exit).toEqual({ code: null, signal: null, reason: 'disabled' });
    expect(broadcaster.published).toEqual([
      {
        terminalId: mine.id.value,
        event: {
          type: 'terminal.exited',
          payload: { terminalId: mine.id.value, code: null, reason: 'disabled' },
        },
      },
    ]);
  });

  it("never touches somebody else's terminal", () => {
    const { registry, useCase } = setUp();
    const theirs = aTerminal({ id: '01J0TRM789ABCDEFGHJKMNPQBB', ownerId: OTHER.value });
    theirs.moveTo('running');
    registry.add(
      { terminal: theirs, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OTHER,
    );

    expect(useCase.execute(REVOKED)).toBe(0);
    expect(theirs.isExited).toBe(false);
  });

  it('skips a terminal of the revoked user already over', () => {
    const { registry, broadcaster, useCase } = setUp();
    const already = aTerminal({ ownerId: REVOKED.value });
    already.exitWith({ code: 0, signal: null, reason: 'closedByUser' });
    registry.add(
      { terminal: already, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      REVOKED,
    );

    expect(useCase.execute(REVOKED)).toBe(0);
    expect(broadcaster.published).toHaveLength(0);
  });
});
