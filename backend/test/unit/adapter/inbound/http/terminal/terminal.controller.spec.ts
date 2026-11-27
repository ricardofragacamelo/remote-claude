import { describe, expect, it } from 'vitest';

import { TerminalController } from '@adapter/inbound/http/terminal/terminal.controller';
import { ReadTerminalProfilesUseCase, SaveTerminalProfilesUseCase } from '@application/terminal';
import type {
  ListedTerminals,
  ListTerminalsQuery,
  ListTerminalsUseCase,
} from '@application/terminal';
import { UserId } from '@domain/auth';
import { aTerminal } from '../../../../../support/builders/terminal.builder';
import {
  ACCOUNT_BASH,
  DETECTED_DASH,
  FakeShellCatalog,
  InMemoryTerminalSettingsRepository,
} from '../../../../../support/fakes/fake-shell-catalog';
import { FixedClock } from '../../../../../support/fakes/fixed-clock';

/** The two profile use cases over a fake disk and an in-memory table. */
function profileUseCases() {
  const catalog = new FakeShellCatalog().withExecutable('/opt/nu');
  const repository = new InMemoryTerminalSettingsRepository();
  return {
    read: new ReadTerminalProfilesUseCase(catalog, repository),
    save: new SaveTerminalProfilesUseCase(catalog, repository, new FixedClock(NOW)),
  };
}

const OWNER = UserId.create('auth|owner');
const NOW = new Date('2026-11-20T12:00:00.000Z');

function controllerOf(answer: ListedTerminals): {
  controller: TerminalController;
  queries: ListTerminalsQuery[];
} {
  const queries: ListTerminalsQuery[] = [];
  const useCase = {
    execute: (query: ListTerminalsQuery) => {
      queries.push(query);
      return Promise.resolve(answer);
    },
  } as unknown as ListTerminalsUseCase;

  const { read, save } = profileUseCases();
  return { controller: new TerminalController(useCase, read, save), queries };
}

describe('GET /terminals — plan 12, S-79, F1 · B-10', () => {
  it('answers the listed terminals, mapped to the wire shape', async () => {
    const terminal = aTerminal();
    const { controller } = controllerOf({
      terminals: [terminal],
      enabled: true,
      stepUp: { satisfiedUntil: NOW },
      limits: { maxPerUser: 5, maxConcurrent: 20 },
    });

    const payload = await controller.read({ folder: '/srv/projects/app' }, OWNER, NOW);

    expect(payload).toEqual({
      terminals: [
        {
          terminalId: terminal.id.value,
          folder: terminal.folder.value,
          profile: terminal.profile,
          shell: terminal.shell,
          cols: terminal.cols,
          rows: terminal.rows,
          startedAt: terminal.startedAt.toISOString(),
        },
      ],
      enabled: true,
      stepUp: { satisfiedUntil: NOW.toISOString() },
      limits: { maxPerUser: 5, maxConcurrent: 20 },
    });
  });

  it('answers satisfiedUntil null when the use case reports none', async () => {
    const { controller } = controllerOf({
      terminals: [],
      enabled: false,
      stepUp: { satisfiedUntil: null },
      limits: { maxPerUser: 5, maxConcurrent: 20 },
    });

    const payload = await controller.read({ folder: '/srv/projects/app' }, OWNER, null);

    expect(payload.stepUp).toEqual({ satisfiedUntil: null });
  });

  it("hands the use case the caller, the folder and this request's own auth_time", async () => {
    const { controller, queries } = controllerOf({
      terminals: [],
      enabled: true,
      stepUp: { satisfiedUntil: null },
      limits: { maxPerUser: 5, maxConcurrent: 20 },
    });

    await controller.read({ folder: '/srv/projects/app' }, OWNER, NOW);

    expect(queries).toEqual([{ userId: OWNER, folder: '/srv/projects/app', authTime: NOW }]);
  });
});

describe('GET and PUT /terminals/profiles — plan 12, B-14', () => {
  function controller(): TerminalController {
    const { read, save } = profileUseCases();
    return new TerminalController({} as ListTerminalsUseCase, read, save);
  }

  it('answers the profiles, the default and shell integration in the wire shape', async () => {
    expect(await controller().profiles(OWNER)).toEqual({
      profiles: [ACCOUNT_BASH, DETECTED_DASH],
      defaultProfile: null,
      shellIntegration: true,
    });
  });

  it('saves and answers the new view', async () => {
    const terminals = controller();

    const saved = await terminals.save(
      {
        custom: [{ name: 'nu', path: '/opt/nu', args: [] }],
        defaultProfile: 'nu',
        shellIntegration: false,
      },
      OWNER,
    );

    expect(saved).toEqual({
      profiles: [
        ACCOUNT_BASH,
        DETECTED_DASH,
        { name: 'nu', path: '/opt/nu', args: [], source: 'custom' },
      ],
      defaultProfile: 'nu',
      shellIntegration: false,
    });
    expect(await terminals.profiles(OWNER)).toEqual(saved);
  });
});
