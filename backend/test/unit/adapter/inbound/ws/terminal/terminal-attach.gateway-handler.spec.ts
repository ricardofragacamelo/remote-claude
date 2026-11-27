import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { TerminalAttachHandler } from '@adapter/inbound/ws/terminal/terminal-attach.gateway-handler';
import type {
  AttachedTerminal,
  AttachTerminalCommand,
  AttachTerminalUseCase,
} from '@application/terminal';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { aTerminal, TERMINAL_ID } from '../../../../../support/builders/terminal.builder';
import { aWsContext } from '../../../../../support/builders/ws-context.builder';

function frame(payload: unknown): Envelope {
  return {
    v: 1,
    id: 'cmd-1',
    kind: 'command',
    type: 'terminal.attach',
    ts: '2026-11-20T12:00:00.000Z',
    payload: payload as Readonly<Record<string, unknown>>,
  };
}

function fakeAttach(answer: AttachedTerminal): {
  useCase: AttachTerminalUseCase;
  commands: AttachTerminalCommand[];
} {
  const commands: AttachTerminalCommand[] = [];
  const useCase = {
    execute: (command: AttachTerminalCommand) => {
      commands.push(command);
      return Promise.resolve(answer);
    },
  } as unknown as AttachTerminalUseCase;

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

describe('TerminalAttachHandler — plan 12, D-07, F1 · B-10', () => {
  it('answers terminal.attached with the screen and the stream position', async () => {
    const terminal = aTerminal({ cols: 120, rows: 40 });
    const { useCase } = fakeAttach({ terminal, snapshot: 'the screen', seq: 7 });
    const { hub } = fakeHub();
    const context = aWsContext({ frame: frame({ terminalId: TERMINAL_ID }) });

    const outcome = await new TerminalAttachHandler(useCase, hub as never).handle(context);

    expect(outcome.ack).toEqual({
      type: 'terminal.attached',
      payload: { terminalId: TERMINAL_ID, cols: 120, rows: 40, snapshot: 'the screen', seq: 7 },
    });
  });

  it('calls takeOver only after the ack is built, in publish()', async () => {
    const { useCase } = fakeAttach({ terminal: aTerminal(), snapshot: '', seq: 0 });
    const { hub, calls } = fakeHub();
    const context = aWsContext({ frame: frame({ terminalId: TERMINAL_ID }) });

    const outcome = await new TerminalAttachHandler(useCase, hub as never).handle(context);
    expect(calls).toEqual([]); // not yet — only after publish() runs

    outcome.publish();

    expect(calls).toEqual([[TERMINAL_ID, 'c1']]);
  });

  it('never takes the terminal over when the use case refuses the attach', async () => {
    const { hub, calls } = fakeHub();
    const useCase = {
      execute: () => Promise.reject(new Error('refused')),
    } as unknown as AttachTerminalUseCase;
    const context = aWsContext({ frame: frame({ terminalId: TERMINAL_ID }) });

    await expect(new TerminalAttachHandler(useCase, hub as never).handle(context)).rejects.toThrow(
      'refused',
    );
    expect(calls).toEqual([]);
  });

  it('refuses a frame missing terminalId', async () => {
    const { useCase } = fakeAttach({ terminal: aTerminal(), snapshot: '', seq: 0 });
    const { hub } = fakeHub();
    const context = aWsContext({ frame: frame({}) });

    await expect(new TerminalAttachHandler(useCase, hub as never).handle(context)).rejects.toThrow(
      InputValidationError,
    );
  });
});
