import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { TerminalOpenHandler } from '@adapter/inbound/ws/terminal/terminal-open.gateway-handler';
import type { OpenTerminalCommand, OpenTerminalUseCase } from '@application/terminal';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { aTerminal, TERMINAL_ID } from '../../../../../support/builders/terminal.builder';
import { aWsContext } from '../../../../../support/builders/ws-context.builder';

function frame(payload: unknown): Envelope {
  return {
    v: 1,
    id: 'cmd-1',
    kind: 'command',
    type: 'terminal.open',
    ts: '2026-11-20T12:00:00.000Z',
    payload: payload as Readonly<Record<string, unknown>>,
  };
}

function fakeOpen(): { useCase: OpenTerminalUseCase; commands: OpenTerminalCommand[] } {
  const commands: OpenTerminalCommand[] = [];
  const useCase = {
    execute: (command: OpenTerminalCommand) => {
      commands.push(command);
      return Promise.resolve({ terminal: aTerminal() });
    },
  } as unknown as OpenTerminalUseCase;

  return { useCase, commands };
}

function fakeHub(): {
  hub: { takeOver: (terminalId: string, connectionId: string) => void };
  calls: [string, string][];
} {
  const calls: [string, string][] = [];
  return {
    hub: { takeOver: (terminalId, connectionId) => calls.push([terminalId, connectionId]) },
    calls,
  };
}

describe('TerminalOpenHandler — plan 12, D-07, F1 · B-10', () => {
  it('opens with the default profile, answering terminal.opened directly', async () => {
    const { useCase } = fakeOpen();
    const { hub } = fakeHub();
    const context = aWsContext({
      frame: frame({ folder: '/srv/projects/app', cols: 80, rows: 24 }),
    });

    const outcome = await new TerminalOpenHandler(useCase, hub as never).handle(context);

    expect(outcome.ack.type).toBe('terminal.opened');
    expect(outcome.ack.payload).toMatchObject({ terminalId: TERMINAL_ID, cols: 80, rows: 24 });
    expect(outcome.then).toEqual([]);
  });

  it('becomes the one watcher of the terminal it just opened, once publish() runs', async () => {
    const { useCase } = fakeOpen();
    const { hub, calls } = fakeHub();
    const context = aWsContext({
      frame: frame({ folder: '/srv/projects/app', cols: 80, rows: 24 }),
      connectionId: 'c1',
    });

    const outcome = await new TerminalOpenHandler(useCase, hub as never).handle(context);
    expect(calls).toEqual([]); // not yet — only after publish() runs

    outcome.publish();

    expect(calls).toEqual([[TERMINAL_ID, 'c1']]);
  });

  it('hands the use case the caller as a Principal, from the context', async () => {
    const { useCase, commands } = fakeOpen();
    const { hub } = fakeHub();
    const context = aWsContext({
      frame: frame({ folder: '/srv/projects/app', cols: 80, rows: 24 }),
      clientId: 'remote-claude-mobile',
      installId: 'device-1',
    });

    await new TerminalOpenHandler(useCase, hub as never).handle(context);

    expect(commands[0]?.principal).toMatchObject({
      clientId: 'remote-claude-mobile',
      installId: 'device-1',
    });
  });

  it('passes a named profile through — resolving it belongs to the use case (B-14)', async () => {
    const { useCase, commands } = fakeOpen();
    const { hub } = fakeHub();
    const context = aWsContext({
      frame: frame({ folder: '/srv/projects/app', cols: 80, rows: 24, profile: 'fish' }),
    });

    await new TerminalOpenHandler(useCase, hub as never).handle(context);

    expect(commands[0]?.profile).toBe('fish');
  });

  it('leaves the profile out when the frame names none, so the default applies', async () => {
    const { useCase, commands } = fakeOpen();
    const { hub } = fakeHub();
    const context = aWsContext({
      frame: frame({ folder: '/srv/projects/app', cols: 80, rows: 24 }),
    });

    await new TerminalOpenHandler(useCase, hub as never).handle(context);

    expect(commands[0]).not.toHaveProperty('profile');
  });

  it('describes the socket for the trail: id, client kind and peer address — D-03', async () => {
    const { useCase, commands } = fakeOpen();
    const { hub } = fakeHub();

    await new TerminalOpenHandler(useCase, hub as never).handle(
      aWsContext({
        frame: frame({ folder: '/srv/projects/app', cols: 80, rows: 24 }),
        connectionId: 'c9',
        remoteAddress: '192.168.0.4',
      }),
    );
    await new TerminalOpenHandler(useCase, hub as never).handle(
      aWsContext({
        frame: frame({ folder: '/srv/projects/app', cols: 80, rows: 24 }),
        installId: 'device-1',
        remoteAddress: null,
      }),
    );

    expect(commands.map((command) => command.connection)).toEqual([
      { connectionId: 'c9', clientKind: 'web', address: '192.168.0.4' },
      { connectionId: expect.any(String), clientKind: 'app', address: null },
    ]);
  });

  it('refuses a frame missing a required field', async () => {
    const { useCase } = fakeOpen();
    const { hub } = fakeHub();
    const context = aWsContext({ frame: frame({ folder: '/srv/projects/app' }) });

    await expect(new TerminalOpenHandler(useCase, hub as never).handle(context)).rejects.toThrow(
      InputValidationError,
    );
  });
});
