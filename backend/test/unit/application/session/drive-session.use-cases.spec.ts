import { AgentUnavailableError, EngineCapabilityUnavailableError } from '@domain/engine';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  CloseSessionUseCase,
  CommandCatalog,
  CompactSessionUseCase,
  EngineRegistry,
  InterruptSessionUseCase,
  ListSessionCommandsUseCase,
  PromptSessionUseCase,
  ReconnectMcpServerUseCase,
  SessionEnder,
  SessionRegistry,
  SetSessionModelUseCase,
  SetSessionPermissionModeUseCase,
  ToggleMcpServerUseCase,
} from '@application/session';
import { UserId } from '@domain/auth';
import { McpServerNotFoundError } from '@domain/mcp';
import {
  InvalidSessionIdError,
  SessionForbiddenError,
  SessionLockedError,
  SessionNotFoundError,
  UnknownCommandError,
} from '@domain/session';
import type { CommandMenu, Session } from '@domain/session';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import {
  aClock,
  aCommand,
  aRegistry,
  aSession,
  RecordingHandle,
  SESSION_ID,
} from '../../../support/builders/session.builder';
import { RecordingBroadcaster } from '../../../support/fakes/recording-broadcaster';
import { SequentialIds } from '../../../support/fakes/sequential-ids';
import { StubEngine } from '../../../support/fakes/stub-engine';
import { StubPermissionGate } from '../../../support/fakes/stub-permission-gate';
import {
  aContextResolver,
  ScriptedReferenceInspector,
} from '../../../support/fakes/scripted-reference-inspector';
import { WorkspaceNotAllowedError } from '@domain/workspace';

const owner = UserId.create('auth|owner');
const stranger = UserId.create('auth|stranger');

describe('the commands that drive a running session', () => {
  let registry: SessionRegistry;
  let handle: RecordingHandle;
  let session: Session;
  let broadcaster: RecordingBroadcaster;
  let clock: FixedClock;

  beforeEach(() => {
    session = aSession();
    clock = aClock();
    const built = aRegistry([session], 10, clock);
    registry = built.registry;
    handle = built.handles.get(SESSION_ID) as RecordingHandle;
    broadcaster = new RecordingBroadcaster();
  });

  describe('prompt', () => {
    const prompter = (): PromptSessionUseCase =>
      new PromptSessionUseCase(registry, new CommandCatalog(), {
        ids: new SequentialIds('01J0QUE0000000000000000'),
        broadcaster,
        context: aContextResolver(),
      });

    /**
     * A prompt as the gateway handles it: checked, and handed to the CLI once acknowledged — here, as
     * soon as the check resolves, so the order of the sends is the order the checks resolved in.
     */
    const sent = (prompt: PromptSessionUseCase, text: string): Promise<void> =>
      prompt.execute(SESSION_ID, text, owner).then((send) => {
        send();
      });

    it('queues the turn', async () => {
      await sent(prompter(), 'hello');

      expect(handle.prompts).toEqual(['hello']);
    });

    describe('the budgets — plan 16, B-26', () => {
      const refusal = new Error('a blocking budget is exhausted');
      const admitted: [string, string][] = [];
      let refuse = false;

      const admitting = (): PromptSessionUseCase =>
        new PromptSessionUseCase(registry, new CommandCatalog(), {
          ids: new SequentialIds('01J0QUE0000000000000000'),
          broadcaster,
          context: aContextResolver(),
          admission: {
            admit: (userId, workspace) => {
              admitted.push([userId.value, workspace.value]);
              return refuse ? Promise.reject(refusal) : Promise.resolve();
            },
          },
        });

      beforeEach(() => {
        admitted.length = 0;
        refuse = false;
      });

      it('asks the budgets of the owner, for the session’s folder, before the turn — S-101', async () => {
        await sent(admitting(), 'hello');

        expect(admitted).toEqual([['auth|owner', session.workspace.value]]);
        expect(handle.prompts).toEqual(['hello']);
      });

      it('refuses a prompt the budgets refuse, and sends nothing — S-101', async () => {
        refuse = true;

        await expect(sent(admitting(), 'one more')).rejects.toBe(refusal);
        expect(handle.prompts).toEqual([]);
        expect(session.prompts.turnOpen).toBe(false);
      });

      it('queues what was admitted while a turn ran, and refuses what is sent after — S-102', async () => {
        const prompt = admitting();
        await sent(prompt, 'the turn that crosses');
        await sent(prompt, 'queued behind it');
        refuse = true;

        await expect(sent(prompt, 'sent after')).rejects.toBe(refusal);
        expect(admitted).toHaveLength(3);
        expect(broadcaster.types).toContain('prompt.queued');
      });
    });

    describe('while an undo is putting files back — plan 05, B-27', () => {
      beforeEach(() => {
        session.moveTo('idle');
      });

      it('refuses the prompt as locked, and sends nothing — S-54', async () => {
        session.beginRewind();

        await expect(sent(prompter(), 'carry on')).rejects.toThrow(SessionLockedError);
        expect(handle.prompts).toEqual([]);
      });

      it('says the lock is the undo, not a turn — S-54', async () => {
        session.beginRewind();

        await expect(prompter().execute(SESSION_ID, 'carry on', owner)).rejects.toMatchObject({
          params: { reason: 'rewindRunning' },
        });
      });

      it('refuses a slash command whose menu was being read when the undo began — S-55', async () => {
        // The menu is read from the CLI, and the undo can take the lock in that gap. Checked only
        // before the read, the command would go through onto a disk halfway back.
        handle.commands = [aCommand('init')];
        let release = (): void => undefined;
        handle.commandsHeld = new Promise((resolve) => {
          release = resolve;
        });

        const prompt = prompter().execute(SESSION_ID, '/init', owner);
        while (handle.commandCalls === 0) {
          await Promise.resolve();
        }
        session.beginRewind();
        release();

        await expect(prompt).rejects.toThrow(SessionLockedError);
      });

      it('takes the prompt again once the undo is over — S-54', async () => {
        session.beginRewind();
        session.endRewind();

        await sent(prompter(), 'carry on');

        expect(handle.prompts).toEqual(['carry on']);
      });
    });

    it('queues a second prompt rather than refusing it, and says so to everybody — S-22, S-156', async () => {
      // Held by the backend and not by the SDK, which folds a mid-turn prompt into the turn running
      // (plan 08, D-14): it waits, visibly, and runs as a turn of its own.
      const prompt = prompter();

      await Promise.all([sent(prompt, 'first'), sent(prompt, 'second')]);

      expect(handle.prompts).toEqual(['first']);
      expect(broadcaster.events.map((entry) => entry.event)).toEqual([
        {
          type: 'message.completed',
          payload: {
            messageId: 'prompt-1',
            role: 'user',
            content: [{ type: 'text', blockId: 'prompt-1:0', text: 'first' }],
            promptedBy: 'web',
          },
        },
        {
          type: 'prompt.queued',
          payload: {
            queueId: expect.stringMatching(/^q_/) as unknown,
            position: 1,
            promptedBy: 'web',
            preview: 'second',
          },
        },
      ]);
      expect(session.prompts.turnEnded()?.text).toBe('second');
    });

    describe('with context — plan 08, B-44', () => {
      it('sends the context composed after the text, and what the log may say beside it', async () => {
        await prompter()
          .execute(SESSION_ID, 'explain', owner, 'web', [{ path: 'src/a.ts' }])
          .then((send) => {
            send();
          });

        expect(handle.prompts).toEqual(['explain\n\n<reference path="src/a.ts" />']);
        expect(handle.extras[0]).toEqual({
          typed: 'explain',
          images: [],
          context: [{ kind: 'file', path: 'src/a.ts', bytes: 8 }],
        });
      });

      it('queues a prompt with context during a turn, with its context — S-205', async () => {
        const prompt = prompter();
        await sent(prompt, 'first');

        await prompt
          .execute(SESSION_ID, 'second', owner, 'web', [{ kind: 'folder', path: 'docs' }])
          .then((send) => {
            send();
          });

        expect(broadcaster.events[1]?.event.payload).toMatchObject({ preview: 'second' });
        const next = session.prompts.turnEnded();
        expect(next?.text).toBe('second\n\n<reference path="docs" kind="folder" />');
        expect(next?.extras?.context).toEqual([{ kind: 'folder', path: 'docs' }]);
      });

      it('refuses the whole prompt when one item is refused, and sends nothing — S-199', async () => {
        const inspector = new ScriptedReferenceInspector().refuse(
          '../out',
          new WorkspaceNotAllowedError('/srv/projects/out'),
        );
        const prompt = new PromptSessionUseCase(registry, new CommandCatalog(), {
          ids: new SequentialIds(),
          broadcaster,
          context: aContextResolver(inspector),
        });

        await expect(
          prompt.execute(SESSION_ID, 'x', owner, 'web', [{ path: 'ok.ts' }, { path: '../out' }]),
        ).rejects.toBeInstanceOf(WorkspaceNotAllowedError);
        expect(handle.prompts).toEqual([]);
        expect(session.prompts.turnOpen).toBe(false);
      });
    });

    it('names the client that sent a queued prompt', async () => {
      const prompt = prompter();
      await sent(prompt, 'first');

      await prompt.execute(SESSION_ID, 'from the phone', owner, 'mobile').then((send) => {
        send();
      });

      expect(broadcaster.events[1]?.event).toMatchObject({
        type: 'prompt.queued',
        payload: { promptedBy: 'mobile' },
      });
    });

    it('says the prompt that went to Claude as it was typed, under the id the conversation keeps it, and who sent it — S-273', async () => {
      await prompter()
        .execute(SESSION_ID, 'from the phone', owner, 'mobile', [{ path: 'src/a.ts' }])
        .then((send) => {
          send();
        });

      expect(broadcaster.events.map((entry) => entry.event)).toEqual([
        {
          type: 'message.completed',
          payload: {
            messageId: 'prompt-1',
            role: 'user',
            content: [{ type: 'text', blockId: 'prompt-1:0', text: 'from the phone' }],
            promptedBy: 'mobile',
          },
        },
      ]);
    });

    it('preserves the order the prompts arrived in — S-23', async () => {
      const prompt = prompter();

      await Promise.all(['a', 'b', 'c'].map((text) => sent(prompt, text)));

      expect(handle.prompts).toEqual(['a']);
      expect([session.prompts.turnEnded()?.text, session.prompts.turnEnded()?.text]).toEqual([
        'b',
        'c',
      ]);
    });

    it('refuses a session that is not running', async () => {
      await expect(
        new PromptSessionUseCase(aRegistry([]).registry, new CommandCatalog(), {
          ids: new SequentialIds(),
          broadcaster,
          context: aContextResolver(),
        }).execute(SESSION_ID, 'x', owner),
      ).rejects.toThrow(SessionNotFoundError);
    });

    it("refuses somebody else's session as forbidden, not as absent", async () => {
      await expect(prompter().execute(SESSION_ID, 'x', stranger)).rejects.toThrow(
        SessionForbiddenError,
      );
    });

    it('refuses an id that is not a ULID', async () => {
      await expect(prompter().execute('nope', 'x', owner)).rejects.toThrow(InvalidSessionIdError);
    });

    describe('a slash command', () => {
      beforeEach(() => {
        handle.cliVersion = '2.1.277';
        handle.commands = [
          aCommand('init'),
          aCommand('usage', { aliases: ['cost'] }),
          aCommand('agents', { description: '(removed) Ask Claude to manage subagents' }),
        ];
      });

      it('sends a command the installation has — S-32', async () => {
        await sent(prompter(), '/init');

        expect(handle.prompts).toEqual(['/init']);
      });

      it('sends a command named by its alias', async () => {
        await sent(prompter(), '/cost');

        expect(handle.prompts).toEqual(['/cost']);
      });

      it('sends a command the menu hides: hiding is not refusing — D-05', async () => {
        await sent(prompter(), '/agents');

        expect(handle.prompts).toEqual(['/agents']);
      });

      it('hands nothing to the CLI until the caller runs the send — the ack goes first', async () => {
        const send = await prompter().execute(SESSION_ID, '/init', owner);

        expect(handle.prompts).toEqual([]);
        send();
        expect(handle.prompts).toEqual(['/init']);
      });

      it('refuses a command the installation does not have, and sends nothing — S-34', async () => {
        const refusal = prompter().execute(SESSION_ID, '/heapsnap now', owner);

        await expect(refusal).rejects.toThrow(UnknownCommandError);
        await expect(refusal).rejects.toMatchObject({
          code: 'INVALID_INPUT',
          messageKey: 'session.error.unknownCommand',
          params: { command: 'heapsnap' },
        });
        expect(handle.prompts).toEqual([]);
      });

      it('never asks the installation about a prompt that is not a command', async () => {
        await sent(prompter(), '/tmp/build is empty, why?');

        expect(handle.prompts).toEqual(['/tmp/build is empty, why?']);
        expect(handle.commandCalls).toBe(0);
      });

      it('refuses nothing when the list cannot be had — S-31', async () => {
        handle.commandsFailWith = new AgentUnavailableError('claude', SESSION_ID);

        await sent(prompter(), '/whatever');

        expect(handle.prompts).toEqual(['/whatever']);
      });

      it('keeps the order when a command has to wait for the list', async () => {
        let release = (): void => undefined;
        handle.commandsHeld = new Promise<void>((resolve) => {
          release = resolve;
        });
        const prompt = prompter();

        const first = sent(prompt, '/init');
        const second = sent(prompt, 'and then this');
        release();
        await Promise.all([first, second]);

        // The command goes first and the prompt after it waits its turn, in the order they arrived.
        expect(handle.prompts).toEqual(['/init']);
        expect(session.prompts.turnEnded()?.text).toBe('and then this');
      });

      it('lets the prompt after a refused one through', async () => {
        const prompt = prompter();

        const refused = sent(prompt, '/nope');
        const next = sent(prompt, 'hello');

        await expect(refused).rejects.toThrow(UnknownCommandError);
        await next;
        expect(handle.prompts).toEqual(['hello']);
      });
    });
  });

  describe('list commands', () => {
    /** The engines, the session's one ordering its menu by [menu] — or saying nothing of it. */
    const menuEngines = (menu?: CommandMenu): EngineRegistry => {
      const engine = new StubEngine();
      engine.commandMenu = menu;
      return new EngineRegistry([engine], 'claude');
    };

    it('orders the menu as the engine of the session says, and plainly when it says nothing — plan 28, B-37', async () => {
      handle.commands = [aCommand('zeta'), aCommand('init'), aCommand('remote-claude-user:notes')];

      const plain = await new ListSessionCommandsUseCase(
        registry,
        new CommandCatalog(),
        menuEngines(),
      ).execute(SESSION_ID, owner);
      const ordered = await new ListSessionCommandsUseCase(
        registry,
        new CommandCatalog(),
        menuEngines({ suggested: ['zeta'], pluginOrigins: { 'remote-claude-user': 'user' } }),
      ).execute(SESSION_ID, owner);

      expect(
        plain.commands.map((command) => [command.name, command.origin, command.suggested]),
      ).toEqual([
        ['init', 'project', false],
        ['remote-claude-user:notes', 'project', false],
        ['zeta', 'project', false],
      ]);
      expect(
        ordered.commands.map((command) => [command.name, command.origin, command.suggested]),
      ).toEqual([
        ['zeta', 'project', true],
        ['init', 'project', false],
        ['remote-claude-user:notes', 'user', false],
      ]);
    });

    it('answers the menu with the version of the CLI — S-29, S-60', async () => {
      handle.cliVersion = '2.1.277';
      handle.commands = [
        aCommand('zeta'),
        aCommand('init'),
        aCommand('__remote-workflow'),
        aCommand('extra-usage', { description: 'Renamed to /usage-credits' }),
      ];

      const menu = await new ListSessionCommandsUseCase(
        registry,
        new CommandCatalog(),
        menuEngines({ suggested: ['init'], pluginOrigins: {} }),
      ).execute(SESSION_ID, owner);

      expect(menu.cliVersion).toBe('2.1.277');
      expect(menu.commands.map((command) => [command.name, command.suggested])).toEqual([
        ['init', true],
        ['zeta', false],
      ]);
    });

    it("refuses somebody else's session", async () => {
      await expect(
        new ListSessionCommandsUseCase(registry, new CommandCatalog(), menuEngines()).execute(
          SESSION_ID,
          stranger,
        ),
      ).rejects.toThrow(SessionForbiddenError);
    });

    it('lets the failure of the CLI through — S-31', async () => {
      handle.commandsFailWith = new AgentUnavailableError('claude', SESSION_ID);

      await expect(
        new ListSessionCommandsUseCase(registry, new CommandCatalog(), menuEngines()).execute(
          SESSION_ID,
          owner,
        ),
      ).rejects.toThrow(AgentUnavailableError);
    });
  });

  describe('compact — plan 28, B-23', () => {
    const compactor = (): CompactSessionUseCase =>
      new CompactSessionUseCase(
        registry,
        new PromptSessionUseCase(registry, new CommandCatalog(), {
          ids: new SequentialIds('01J0QUE0000000000000000'),
          broadcaster,
          context: aContextResolver(),
        }),
      );

    it("sends the engine's own prompt through the queue, once acknowledged — S-69", async () => {
      handle.compactionPrompt = '/squash';
      handle.commands = [aCommand('squash')];

      const send = await compactor().execute(SESSION_ID, owner, 'mobile');
      expect(handle.prompts).toEqual([]);
      send();

      expect(handle.prompts).toEqual(['/squash']);
    });

    it('queues the compaction behind a running turn, like any prompt — S-69', async () => {
      handle.commands = [aCommand('compact')];
      const prompt = new PromptSessionUseCase(registry, new CommandCatalog(), {
        ids: new SequentialIds('01J0QUE0000000000000000'),
        broadcaster,
        context: aContextResolver(),
      });
      const compact = new CompactSessionUseCase(registry, prompt);

      await Promise.all([
        prompt.execute(SESSION_ID, 'first', owner).then((send) => {
          send();
        }),
        compact.execute(SESSION_ID, owner).then((send) => {
          send();
        }),
      ]);

      expect(handle.prompts).toEqual(['first']);
      expect(broadcaster.events.map((entry) => entry.event.type)).toContain('prompt.queued');
      expect(session.prompts.turnEnded()?.text).toBe('/compact');
    });

    it('refuses an engine without the capability, and sends nothing — S-70', async () => {
      handle.capabilities = { ...handle.capabilities, compaction: false };

      await expect(compactor().execute(SESSION_ID, owner)).rejects.toMatchObject({
        code: 'ENGINE_CAPABILITY_UNAVAILABLE',
        params: { capability: 'compaction' },
      });
      expect(handle.prompts).toEqual([]);
    });

    it('refuses an engine that says it compacts but gave no prompt for it — S-70', async () => {
      delete handle.compactionPrompt;

      await expect(compactor().execute(SESSION_ID, owner)).rejects.toBeInstanceOf(
        EngineCapabilityUnavailableError,
      );
      expect(handle.prompts).toEqual([]);
    });

    it("refuses somebody else's session, and a session that is not running", async () => {
      await expect(compactor().execute(SESSION_ID, stranger)).rejects.toThrow(
        SessionForbiddenError,
      );
      await expect(
        new CompactSessionUseCase(
          aRegistry([]).registry,
          new PromptSessionUseCase(aRegistry([]).registry, new CommandCatalog(), {
            ids: new SequentialIds(),
            broadcaster,
            context: aContextResolver(),
          }),
        ).execute(SESSION_ID, owner),
      ).rejects.toThrow(SessionNotFoundError);
    });
  });

  describe('interrupt', () => {
    it('forwards the control request', async () => {
      await new InterruptSessionUseCase(registry).execute(SESSION_ID, owner);

      expect(handle.interrupts).toBe(1);
    });

    it('refuses a session that is already over — S-29', () => {
      // Nothing persists a live session, so "closed" and "never existed" are the same answer.
      return expect(
        new InterruptSessionUseCase(aRegistry([]).registry).execute(SESSION_ID, owner),
      ).rejects.toThrow(SessionNotFoundError);
    });
  });

  describe('setModel', () => {
    it('changes it on the subprocess and on the session', async () => {
      await new SetSessionModelUseCase(registry).execute(SESSION_ID, 'claude-opus-5', owner);

      expect(handle.models).toEqual(['claude-opus-5']);
      expect(session.model).toBe('claude-opus-5');
    });

    it('leaves the session alone when the subprocess refused', async () => {
      // The entity records what the SDK actually accepted, never what we asked for: a session
      // reporting a model it is not running is worse than one that failed visibly.
      handle.failWith = new Error('no such model');

      await expect(
        new SetSessionModelUseCase(registry).execute(SESSION_ID, 'nope', owner),
      ).rejects.toThrow('no such model');
      expect(session.model).toBe('claude-sonnet-5');
    });
  });

  describe('setPermissionMode', () => {
    it('changes it on the subprocess and on the session, then tells the gate', async () => {
      const gate = new StubPermissionGate();

      await new SetSessionPermissionModeUseCase(registry, gate).execute(
        SESSION_ID,
        'acceptEdits',
        owner,
      );

      expect(handle.modes).toEqual(['acceptEdits']);
      expect(session.permissionMode).toBe('acceptEdits');
      expect(gate.modes).toEqual([{ sessionId: SESSION_ID, mode: 'acceptEdits' }]);
    });

    it('keeps Permitir tudo on the session and hands it to the gate — plan 23, S-07', async () => {
      // The entity holds our mode, because the next request reads it; what the SDK is told is the
      // runner's business (`sdkPermissionMode`), and the handle here records what it was asked.
      const gate = new StubPermissionGate();

      await new SetSessionPermissionModeUseCase(registry, gate).execute(
        SESSION_ID,
        'allowAll',
        owner,
      );

      expect(session.permissionMode).toBe('allowAll');
      expect(gate.modes).toEqual([{ sessionId: SESSION_ID, mode: 'allowAll' }]);
    });

    it('ends with the session and the subprocess agreeing when two clients switch at once — plan 23, S-100', async () => {
      const gate = new StubPermissionGate();
      const switching = new SetSessionPermissionModeUseCase(registry, gate);

      await Promise.all([
        switching.execute(SESSION_ID, 'allowAll', owner),
        switching.execute(SESSION_ID, 'ask', owner),
      ]);

      expect(handle.modes).toEqual(['allowAll', 'ask']);
      expect(session.permissionMode).toBe(handle.modes.at(-1));
      expect(gate.modes.at(-1)).toEqual({ sessionId: SESSION_ID, mode: 'ask' });
    });

    it('tells the gate nothing when the subprocess refused the mode', async () => {
      const gate = new StubPermissionGate();
      handle.failWith = new Error('no such mode');

      await expect(
        new SetSessionPermissionModeUseCase(registry, gate).execute(SESSION_ID, 'readOnly', owner),
      ).rejects.toThrow('no such mode');
      expect(session.permissionMode).not.toBe('readOnly');
      expect(gate.modes).toEqual([]);
    });
  });

  describe('activity — plan 05, D-02', () => {
    it('counts any command of the owner as activity, resetting the idle clock — S-04', async () => {
      clock.advance(60_000);

      await new InterruptSessionUseCase(registry).execute(SESSION_ID, owner);

      expect(session.lastActivityAt).toEqual(clock.now());
    });

    it("does not count somebody else's refused command — S-04", async () => {
      const before = session.lastActivityAt;
      clock.advance(60_000);

      await expect(
        new InterruptSessionUseCase(registry).execute(SESSION_ID, stranger),
      ).rejects.toThrow(SessionForbiddenError);
      expect(session.lastActivityAt).toEqual(before);
    });
  });

  describe('toggleMcpServer — plan 13, B-22', () => {
    it('switches a disabled server on, and reads the fresh status back — S-88', async () => {
      handle.servers = [
        { name: 'docs', status: 'disabled', source: 'ours', toolCount: 0 },
        { name: 'metrics', status: 'connected', source: 'ours', toolCount: 2 },
      ];

      const servers = await new ToggleMcpServerUseCase(registry).execute(
        SESSION_ID,
        'docs',
        true,
        owner,
      );

      expect(handle.mcpToggles).toEqual([{ name: 'docs', enabled: true }]);
      expect(servers?.find((server) => server.name === 'docs')?.status).toBe('connected');
    });

    it('acks turning on what is already on, with no engine call and no second event — S-92', async () => {
      handle.servers = [{ name: 'docs', status: 'connected', source: 'ours', toolCount: 1 }];

      const servers = await new ToggleMcpServerUseCase(registry).execute(
        SESSION_ID,
        'docs',
        true,
        owner,
      );

      expect(servers).toBeNull();
      expect(handle.mcpToggles).toEqual([]);
    });

    it('acks turning off what is already off, the same way — S-92', async () => {
      handle.servers = [{ name: 'docs', status: 'disabled', source: 'ours', toolCount: 0 }];

      const servers = await new ToggleMcpServerUseCase(registry).execute(
        SESSION_ID,
        'docs',
        false,
        owner,
      );

      expect(servers).toBeNull();
      expect(handle.mcpToggles).toEqual([]);
    });

    it('refuses a server this session does not have — S-90', async () => {
      handle.servers = [{ name: 'docs', status: 'connected', source: 'ours', toolCount: 1 }];

      await expect(
        new ToggleMcpServerUseCase(registry).execute(SESSION_ID, 'ghost', true, owner),
      ).rejects.toThrow(McpServerNotFoundError);
      expect(handle.mcpToggles).toEqual([]);
    });

    it('refuses an engine without the mcp capability', async () => {
      handle.capabilities = { ...handle.capabilities, mcp: false };

      await expect(
        new ToggleMcpServerUseCase(registry).execute(SESSION_ID, 'docs', true, owner),
      ).rejects.toMatchObject({
        code: 'ENGINE_CAPABILITY_UNAVAILABLE',
        params: { capability: 'mcp' },
      });
    });

    it('lets the engine’s own failure through — S-91', async () => {
      handle.servers = [{ name: 'docs', status: 'disabled', source: 'ours', toolCount: 0 }];
      handle.failWith = new Error('cli gone');

      await expect(
        new ToggleMcpServerUseCase(registry).execute(SESSION_ID, 'docs', true, owner),
      ).rejects.toThrow('cli gone');
    });

    it("refuses somebody else's session, and a session that is not running — S-89", async () => {
      await expect(
        new ToggleMcpServerUseCase(registry).execute(SESSION_ID, 'docs', true, stranger),
      ).rejects.toThrow(SessionForbiddenError);
      await expect(
        new ToggleMcpServerUseCase(aRegistry([]).registry).execute(SESSION_ID, 'docs', true, owner),
      ).rejects.toThrow(SessionNotFoundError);
    });
  });

  describe('reconnectMcpServer — plan 13, B-22', () => {
    it('asks the engine to reconnect, and reads the fresh status back — S-88', async () => {
      handle.servers = [{ name: 'docs', status: 'failed', source: 'ours', toolCount: 0 }];

      const servers = await new ReconnectMcpServerUseCase(registry).execute(
        SESSION_ID,
        'docs',
        owner,
      );

      expect(handle.mcpReconnects).toEqual(['docs']);
      expect(servers.find((server) => server.name === 'docs')?.status).toBe('connected');
    });

    it('asks again even when the server is already connected — never a no-op like the toggle', async () => {
      handle.servers = [{ name: 'docs', status: 'connected', source: 'ours', toolCount: 1 }];

      await new ReconnectMcpServerUseCase(registry).execute(SESSION_ID, 'docs', owner);

      expect(handle.mcpReconnects).toEqual(['docs']);
    });

    it('refuses a server this session does not have — S-90', async () => {
      await expect(
        new ReconnectMcpServerUseCase(registry).execute(SESSION_ID, 'ghost', owner),
      ).rejects.toThrow(McpServerNotFoundError);
    });

    it('refuses an engine without the mcp capability', async () => {
      handle.capabilities = { ...handle.capabilities, mcp: false };

      await expect(
        new ReconnectMcpServerUseCase(registry).execute(SESSION_ID, 'docs', owner),
      ).rejects.toMatchObject({
        code: 'ENGINE_CAPABILITY_UNAVAILABLE',
        params: { capability: 'mcp' },
      });
    });

    it('lets the engine’s own failure through — S-91', async () => {
      handle.servers = [{ name: 'docs', status: 'failed', source: 'ours', toolCount: 0 }];
      handle.failWith = new Error('cli gone');

      await expect(
        new ReconnectMcpServerUseCase(registry).execute(SESSION_ID, 'docs', owner),
      ).rejects.toThrow('cli gone');
    });

    it("refuses somebody else's session, and a session that is not running — S-89", async () => {
      handle.servers = [{ name: 'docs', status: 'failed', source: 'ours', toolCount: 0 }];

      await expect(
        new ReconnectMcpServerUseCase(registry).execute(SESSION_ID, 'docs', stranger),
      ).rejects.toThrow(SessionForbiddenError);
      await expect(
        new ReconnectMcpServerUseCase(aRegistry([]).registry).execute(SESSION_ID, 'docs', owner),
      ).rejects.toThrow(SessionNotFoundError);
    });
  });

  describe('close', () => {
    it('ends the session, forgets it and announces it', async () => {
      await new CloseSessionUseCase(registry, new SessionEnder(registry, broadcaster)).execute(
        SESSION_ID,
        owner,
      );

      expect(handle.closes).toBe(1);
      expect(session.closeReason).toBe('closedByUser');
      expect(registry.find(session.id)).toBeNull();
      expect(broadcaster.events.at(-1)?.event).toMatchObject({
        type: 'session.closed',
        payload: { reason: 'closedByUser' },
      });
    });

    it('forgets the session even when releasing the subprocess failed', async () => {
      // Whatever the subprocess does on the way out, the entry goes and everybody is told. A
      // registry holding a session whose close threw is a session nobody can act on and nobody
      // can see ending.
      handle.failWith = new Error('already gone');

      await expect(
        new CloseSessionUseCase(registry, new SessionEnder(registry, broadcaster)).execute(
          SESSION_ID,
          owner,
        ),
      ).rejects.toThrow('already gone');

      expect(registry.find(session.id)).toBeNull();
      expect(broadcaster.events.at(-1)?.event.type).toBe('session.closed');
    });

    it("refuses somebody else's session as forbidden, and closes nothing — S-38", async () => {
      // Only the owner may end a session. `403` is what that is: the credential is good, and the
      // caller still may not ([D-17](../../../../docs/plans/01-live-session/decisions.md)).
      await expect(
        new CloseSessionUseCase(registry, new SessionEnder(registry, broadcaster)).execute(
          SESSION_ID,
          stranger,
        ),
      ).rejects.toThrow(SessionForbiddenError);
      expect(handle.closes).toBe(0);
    });
  });
});
