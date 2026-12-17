import { describe, expect, it } from 'vitest';

import { AgentSettingsBuilderModels } from '@adapter/outbound/workflow/agent-settings.builder-models';
import { SessionModuleBuilderSessions } from '@adapter/outbound/workflow/session-module.builder-sessions';
import type { ReadModelsUseCase } from '@application/agent-settings';
import type {
  CloseSessionUseCase,
  EngineRegistry,
  InterruptSessionUseCase,
  PromptSessionUseCase,
  StartSessionUseCase,
} from '@application/session';
import { BUILDER_OUTPUT_SCHEMA } from '@application/workflow';
import type { BuilderSessionOpening } from '@application/workflow';
import type { EngineCapabilities } from '@domain/engine';
import { SessionLimitReachedError } from '@domain/session';
import { WorkspaceNotAllowedError } from '@domain/workspace';
import { ALL_CAPABILITIES } from '../../../../support/builders/session.builder';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const OPENING: BuilderSessionOpening = {
  userId: 'auth|owner',
  workflowId: 'W1',
  workspace: '/srv/projects/app',
  engine: null,
  model: null,
  effort: null,
  outputSchema: BUILDER_OUTPUT_SCHEMA,
};

const STARTED = { session: { id: { value: '01JDS0000000000000000000S1' } } };

function engines(
  capabilities: EngineCapabilities = ALL_CAPABILITIES,
  others: Readonly<Record<string, EngineCapabilities>> = {},
): EngineRegistry {
  return {
    default: { engine: { value: 'stub' }, capabilities },
    require: (name: string) => {
      const own = others[name];
      if (own === undefined) throw new Error(`no engine ${name}`);
      return { engine: { value: name }, capabilities: own };
    },
  } as unknown as EngineRegistry;
}

function adapter(
  start: (command: unknown) => Promise<unknown> = () => Promise.resolve(STARTED),
  registry: EngineRegistry = engines(),
) {
  const calls: unknown[] = [];
  const log = new RecordingLogger();
  const sessions = new SessionModuleBuilderSessions(
    {
      execute: (command: unknown) => (calls.push(['start', command]), start(command)),
    } as unknown as StartSessionUseCase,
    {
      execute: (id: string, text: string) => {
        calls.push(['prompt', id, text]);
        return Promise.resolve(() => calls.push(['sent', id]));
      },
    } as unknown as PromptSessionUseCase,
    {
      execute: (id: string) => (calls.push(['interrupt', id]), Promise.resolve()),
    } as unknown as InterruptSessionUseCase,
    {
      execute: (id: string) => (calls.push(['close', id]), Promise.resolve()),
    } as unknown as CloseSessionUseCase,
    registry,
    log.logger,
  );
  return { sessions, calls, log };
}

describe('the session of the workflow assistant — plan 38, B-06', () => {
  it('opens read-only, asking nobody, as the assistant, with the folder and the schema — S-16', async () => {
    const { sessions, calls } = adapter();

    await expect(sessions.open({ ...OPENING, model: 'big' })).resolves.toEqual({
      sessionId: '01JDS0000000000000000000S1',
    });
    expect(calls[0]).toEqual([
      'start',
      expect.objectContaining({
        workspacePath: '/srv/projects/app',
        model: 'big',
        permissionMode: 'readOnly',
        engine: null,
        resumeFrom: null,
        effort: null,
        openedFrom: 'web',
        startedBy: { kind: 'builder', workflowId: 'W1' },
        outputSchema: BUILDER_OUTPUT_SCHEMA,
        approval: { policy: 'rulesOnly', allow: [] },
      }),
    ]);
  });

  it('opens as the agent chosen, with its effort, checking that agent — not the default', async () => {
    const lacking = { ...ALL_CAPABILITIES, structuredOutput: false };
    const { sessions, calls } = adapter(undefined, engines(lacking, { other: ALL_CAPABILITIES }));

    await sessions.open({ ...OPENING, engine: 'other', model: 'big', effort: 'high' });
    expect(calls[0]).toEqual([
      'start',
      expect.objectContaining({ engine: 'other', model: 'big', effort: 'high' }),
    ]);
    await expect(sessions.open(OPENING)).rejects.toMatchObject({
      code: 'ENGINE_CAPABILITY_UNAVAILABLE',
    });
  });

  it.each([
    ['structuredOutput', { ...ALL_CAPABILITIES, structuredOutput: false }],
    ['readOnly', { ...ALL_CAPABILITIES, permissionModes: ['ask' as const] }],
  ])(
    'refuses an engine without %s before anything opens — S-19',
    async (capability, capabilities) => {
      const { sessions, calls } = adapter(undefined, engines(capabilities));

      await expect(sessions.open(OPENING)).rejects.toMatchObject({
        code: 'ENGINE_CAPABILITY_UNAVAILABLE',
        params: { engine: 'stub', capability },
      });
      expect(calls).toEqual([]);
    },
  );

  it.each([
    [
      'a folder out of the allowed ones — S-18',
      new WorkspaceNotAllowedError('/etc'),
      'WORKSPACE_NOT_ALLOWED',
    ],
    ['the ceiling of sessions — S-21', new SessionLimitReachedError(2), 'SESSION_LIMIT_REACHED'],
  ])('lets %s through with its own code', async (_, refusal, code) => {
    const { sessions, log } = adapter(() => Promise.reject(refusal));

    await expect(sessions.open(OPENING)).rejects.toMatchObject({ code });
    expect(log.lines.map((line) => line.msg)).toContain(
      'the session of the workflow assistant did not open',
    );
  });

  it('prompts, interrupts and closes through the session module — never logging the text', async () => {
    const { sessions, calls, log } = adapter();

    await sessions.prompt('s1', 'auth|owner', 'the secret request');
    await sessions.interrupt('s1', 'auth|owner');
    await sessions.close('s1', 'auth|owner');

    expect(calls).toEqual([
      ['prompt', 's1', 'the secret request'],
      ['sent', 's1'],
      ['interrupt', 's1'],
      ['close', 's1'],
    ]);
    expect(JSON.stringify(log.lines)).not.toContain('the secret request');
  });
});

describe('the models of the engine, for the assistant — plan 38, B-07', () => {
  const view = {
    version: '1',
    permissionModes: [],
    models: [
      {
        value: 'big',
        resolvedModel: null,
        displayName: 'Big',
        description: 'd',
        supportedEffortLevels: [],
      },
    ],
  };

  it('lists the models of the default engine for the folder — S-23', async () => {
    const asked: unknown[] = [];
    const models = new AgentSettingsBuilderModels(
      {
        execute: (...args: unknown[]) => (asked.push(args), Promise.resolve(view)),
      } as unknown as ReadModelsUseCase,
      engines(),
      new RecordingLogger().logger,
    );

    await expect(models.list('auth|owner', '/srv/projects/app')).resolves.toEqual([
      { value: 'big', displayName: 'Big' },
    ]);
    expect(asked[0]).toEqual([
      expect.objectContaining({ value: 'auth|owner' }),
      'stub',
      '/srv/projects/app',
    ]);
    await models.list('auth|owner', '/srv/projects/app', 'other');
    expect(asked[1]).toEqual([expect.anything(), 'other', '/srv/projects/app']);
  });

  it('goes without them when the engine does not answer — S-29', async () => {
    const log = new RecordingLogger();
    const models = new AgentSettingsBuilderModels(
      { execute: () => Promise.reject(new Error('down')) } as unknown as ReadModelsUseCase,
      engines(),
      log.logger,
    );

    await expect(models.list('auth|owner', '/w')).resolves.toBeNull();
    expect(log.lines.map((line) => line.msg)).toContain(
      'the engine did not list its models: the assistant goes without them',
    );
  });
});
