import { beforeEach, describe, expect, it } from 'vitest';

import { PermissionRequest } from '@domain/permission';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import {
  PERMISSION_NOW,
  PERMISSION_OWNER,
  PERMISSION_SESSION,
  TEST_PERMISSION_SETTINGS,
  aPermissionModule,
  aPermissionQuestion,
} from '../../../support/builders/permission.builder';
import type { PermissionHarness } from '../../../support/builders/permission.builder';

/**
 * The four steps `canUseTool` takes, and the order they have to happen in.
 *
 * Every case here is about one of them being skipped or repeated, because that is how a
 * permission system fails: not by refusing something it should have allowed, but by answering a
 * question it never asked, or asking one it has already answered.
 */
describe('RequestPermissionUseCase', () => {
  let harness: PermissionHarness;

  beforeEach(() => {
    harness = aPermissionModule();
  });

  it('records the question before it puts it on anybody`s screen', async () => {
    const outcome = await harness.request.execute(aPermissionQuestion());

    expect(outcome.kind).toBe('pending');
    expect(harness.requests.opened).toEqual(['request-1']);
    expect(harness.broadcaster.frames).toEqual([
      expect.objectContaining({ kind: 'request', frame: expect.anything() }),
    ]);
  });

  it('publishes a question a human can actually decide on', async () => {
    await harness.request.execute(aPermissionQuestion());

    expect(harness.broadcaster.last('permission.requested')).toMatchObject({
      requestId: 'request-1',
      toolUseId: 'toolu-1',
      // The canonical call (plan 28, B-15): no `toolName`, no `input`.
      kind: 'shell',
      label: { messageKey: 'sessions.tool.shell', params: { command: 'rm -rf build/' } },
      subject: { command: 'rm -rf build/' },
      changes: [],
      origin: { engine: 'claude', native: 'Bash' },
      rawInput: { command: 'rm -rf build/' },
      // A key, never prose, and by the kind: the server does not send sentences, and the detail is
      // the command itself rather than a description of it.
      title: 'permission.tool.shell',
      description: 'rm -rf build/',
      riskHint: 'destructive',
      defaultToNo: true,
      suggestions: [
        { scope: 'once', labelKey: 'permission.scope.once' },
        { scope: 'session', labelKey: 'permission.scope.session' },
        {
          scope: 'project',
          labelKey: 'permission.scope.project',
          pattern: 'shell(rm -rf build/)',
          lifetimeMs: 3_600_000,
        },
        {
          scope: 'always',
          labelKey: 'permission.scope.always',
          pattern: 'shell(rm -rf build/)',
          lifetimeMs: 3_600_000,
        },
      ],
    });
    const payload = harness.broadcaster.last('permission.requested');
    expect(payload).not.toHaveProperty('toolName');
    expect(payload).not.toHaveProperty('input');
  });

  describe('the scopes it offers — plan 03, D-12', () => {
    it('offers the persisted scopes with the rule they would grant — S-63', async () => {
      // The narrowest pattern and the configured lifetime, so the screen can say in full what a
      // "don't ask again" reaches before anybody chooses it — the same pattern the answer grants.
      await harness.request.execute(aPermissionQuestion({ input: { command: 'git status' } }));

      const offered = scopesOffered(harness);
      expect(offered.map((suggestion) => suggestion['scope'])).toEqual([
        'once',
        'session',
        'project',
        'always',
      ]);
      expect(offered.slice(2)).toEqual([
        expect.objectContaining({ pattern: 'shell(git status)', lifetimeMs: 3_600_000 }),
        expect.objectContaining({ pattern: 'shell(git status)', lifetimeMs: 3_600_000 }),
      ]);
      // The ephemeral ones say nothing about a rule, because they leave none that outlives them.
      expect(offered[0]).not.toHaveProperty('pattern');
      expect(offered[1]).not.toHaveProperty('lifetimeMs');
    });

    it('offers only the ephemeral scopes for a shell call with nothing a pattern can name — S-64', async () => {
      // Answering with `project` or `always` would be refused (S-58); offering a button the server
      // refuses is worse than not offering it.
      await harness.request.execute(aPermissionQuestion({ input: { note: 'x' } }));

      expect(scopesOffered(harness).map((suggestion) => suggestion['scope'])).toEqual([
        'once',
        'session',
      ]);
      expect(harness.broadcaster.last('permission.requested')).toMatchObject({ reaches: [] });
    });

    it('offers the persisted scopes by prefix when the exact pattern would read back wrong — plan 23, S-53', async () => {
      // `Bash(echo ))` is not a pattern; `Bash(echo:*)` is, and it is the only reach there is. The
      // suggestions carry no `pattern`, so a client that only knows `pattern` does not offer them.
      await harness.request.execute(aPermissionQuestion({ input: { command: 'echo )' } }));

      const offered = scopesOffered(harness);
      expect(offered.map((suggestion) => suggestion['scope'])).toEqual([
        'once',
        'session',
        'project',
        'always',
      ]);
      expect(offered[3]).not.toHaveProperty('pattern');
      expect(harness.broadcaster.last('permission.requested')).toMatchObject({
        reaches: [{ reach: 'prefix', patterns: ['shell(echo:*)'] }],
      });
    });

    it('sends every reach of the invocation, computed by the server — plan 23, S-55', async () => {
      await harness.request.execute(
        aPermissionQuestion({ input: { command: 'git push 2>&1 | tail -5' } }),
      );

      expect(harness.broadcaster.last('permission.requested')).toMatchObject({
        reaches: [
          { reach: 'exact', patterns: ['shell(git push 2>&1 | tail -5)'] },
          { reach: 'prefix', patterns: ['shell(git push:*)', 'shell(tail:*)'] },
        ],
      });
    });

    it('offers the persisted scopes for a tool known only by name — plan 23, S-55', async () => {
      await harness.request.execute(
        aPermissionQuestion({ toolName: 'WebSearch', input: { query: 'vitest' } }),
      );

      expect(scopesOffered(harness).map((suggestion) => suggestion['scope'])).toEqual([
        'once',
        'session',
        'project',
        'always',
      ]);
      expect(harness.broadcaster.last('permission.requested')).toMatchObject({
        reaches: [{ reach: 'tool', patterns: ['web.search'] }],
      });
    });

    it('leaves `project` out of a request that has no project', async () => {
      await harness.request.execute(aPermissionQuestion({ projectPath: null }));

      expect(scopesOffered(harness).map((suggestion) => suggestion['scope'])).toEqual([
        'once',
        'session',
        'always',
      ]);
    });
  });

  it('publishes an empty tool use id rather than breaking a required field', async () => {
    // The SDK does not always give one, and the contract requires the field. An empty string is a
    // truthful "there was none"; a missing field is a frame a generated client refuses.
    await harness.request.execute(aPermissionQuestion({ toolUseId: null, input: { note: 'x' } }));

    expect(harness.broadcaster.last('permission.requested')).toMatchObject({ toolUseId: '' });
    // And no `description`, because nothing in that input is a thing a person could read.
    expect(harness.broadcaster.last('permission.requested')).not.toHaveProperty('description');
  });

  it('arms the one deadline there is — S-63', async () => {
    // The CLI imposes none: a permission was measured hanging for 150 s with nothing giving up.
    await harness.request.execute(aPermissionQuestion());

    expect(harness.scheduler.delays).toEqual([1_000]);
  });

  it('refuses when the deadline passes, with nobody having answered — S-51, S-63', async () => {
    await harness.request.execute(aPermissionQuestion());

    harness.scheduler.fire();
    await Promise.resolve();

    expect(harness.registry.find('request-1')?.resolution).toMatchObject({
      decision: 'deny',
      auto: true,
      resolvedBy: null,
    });
  });

  describe('when the same question arrives twice', () => {
    it('returns the answer it already has, without asking again — S-53', async () => {
      // The SDK redelivers a pending call after a transport gap. Asking twice would put a second
      // card on screen for one invocation; answering twice would run the tool twice.
      await harness.request.execute(aPermissionQuestion());
      await harness.resolve.execute({
        requestId: 'request-1',
        decision: 'allow',
        reason: null,
        scope: 'once',
        userId: PERMISSION_OWNER,
        resolvedFrom: 'web',
        watchesSession: () => true,
      });

      const again = await harness.request.execute(aPermissionQuestion());

      expect(again).toEqual({
        kind: 'settled',
        resolution: expect.objectContaining({ decision: 'allow' }),
      });
      expect(harness.broadcaster.frames.filter((f) => f.kind === 'request')).toHaveLength(1);
    });

    it('hands back the pending one rather than opening a second', async () => {
      await harness.request.execute(aPermissionQuestion());
      const again = await harness.request.execute(aPermissionQuestion());

      expect(again.kind).toBe('pending');
      expect(harness.requests.opened).toEqual(['request-1']);
    });

    it('starts a new question when the id belongs to another session', async () => {
      // `requestId` is minted by the SDK and expected to be unique, but inheriting another
      // session's verdict on the strength of that expectation would authorise a tool nobody was
      // asked about.
      await harness.request.execute(aPermissionQuestion());

      const elsewhere = await harness.request.execute(
        aPermissionQuestion({ sessionId: SessionId.create('01J0ZZZZZZZZZZZZZZZZZZZZZZ') }),
      );

      expect(elsewhere.kind).toBe('pending');
      expect(harness.requests.opened).toEqual(['request-1', 'request-1']);
    });
  });

  describe('when a rule of this session already answers it', () => {
    beforeEach(async () => {
      await harness.request.execute(aPermissionQuestion({ input: { command: 'git status' } }));
      await harness.resolve.execute({
        requestId: 'request-1',
        decision: 'allow',
        reason: null,
        scope: 'session',
        userId: PERMISSION_OWNER,
        resolvedFrom: 'web',
        watchesSession: () => true,
      });
      harness.broadcaster.frames.length = 0;
    });

    it('settles it without disturbing anybody — S-60', async () => {
      const outcome = await harness.request.execute(
        aPermissionQuestion({ requestId: 'request-2', input: { command: 'git status' } }),
      );

      expect(outcome).toEqual({
        kind: 'settled',
        resolution: expect.objectContaining({ decision: 'allow', auto: true }),
      });
      // Nothing was asked: no card and no deadline. What **is** published is the resolution, with
      // `auto: true` — the person has to be able to see that something ran in their name. That
      // part changed with the rules plan (03 · B-03); before it the resolution went unannounced.
      expect(harness.broadcaster.frames).toEqual([
        {
          sessionId: PERMISSION_SESSION.value,
          kind: 'event',
          frame: {
            type: 'permission.resolved',
            payload: {
              requestId: 'request-2',
              decision: 'allow',
              auto: true,
              resolvedBy: PERMISSION_OWNER.value,
              toolUseId: 'toolu-1',
              via: 'rule',
            },
          },
        },
      ]);
      expect(harness.scheduler.armed).toBe(0);
    });

    it('still records it, and still tells the internal bus', async () => {
      await harness.request.execute(
        aPermissionQuestion({ requestId: 'request-2', input: { command: 'git status' } }),
      );

      expect(harness.requests.settled).toContain('request-2');
      expect(harness.events.requestIds).toContain('request-2');
    });

    it('does not answer a different command — S-61', async () => {
      // The rule was written from the invocation, so it is as narrow as what was approved: a
      // person who allowed `git status` has said nothing about `rm -rf build`.
      const outcome = await harness.request.execute(
        aPermissionQuestion({ requestId: 'request-3', input: { command: 'rm -rf build' } }),
      );

      expect(outcome.kind).toBe('pending');
    });

    it('does not answer another person`s question', async () => {
      const outcome = await harness.request.execute(
        aPermissionQuestion({
          requestId: 'request-4',
          input: { command: 'git status' },
          userId: UserId.create('auth|somebody-else'),
        }),
      );

      expect(outcome.kind).toBe('pending');
    });
  });

  it('leaves no rule behind for a one-off yes — S-61', async () => {
    await harness.request.execute(aPermissionQuestion({ input: { command: 'git status' } }));
    await harness.resolve.execute({
      requestId: 'request-1',
      decision: 'allow',
      reason: null,
      scope: 'once',
      userId: PERMISSION_OWNER,
      resolvedFrom: 'web',
      watchesSession: () => true,
    });

    const next = await harness.request.execute(
      aPermissionQuestion({ requestId: 'request-2', input: { command: 'git status' } }),
    );

    expect(next.kind).toBe('pending');
    expect(harness.registry.rulesOf(PERMISSION_SESSION)).toEqual([]);
  });

  it('lists the questions that are still open, and only those', async () => {
    await harness.request.execute(aPermissionQuestion());
    await harness.request.execute(aPermissionQuestion({ requestId: 'request-2' }));
    await harness.settlement.settle(
      harness.registry.find('request-1') as PermissionRequest,
      PermissionRequest.expiry(harness.clock.now()),
      { announce: true },
    );

    expect(harness.request.pendingFor(PERMISSION_SESSION)).toEqual([
      expect.objectContaining({ requestId: 'request-2' }),
    ]);
  });
});

/** The `suggestions` of the last question published. */
function scopesOffered(harness: PermissionHarness): readonly Readonly<Record<string, unknown>>[] {
  const payload = harness.broadcaster.last('permission.requested') as {
    suggestions: readonly Readonly<Record<string, unknown>>[];
  };
  return payload.suggestions;
}

describe('the requests of a run’s session — plan 34, B-23', () => {
  const LONG = 172_800_000;
  const ofRun = { kind: 'workflow' as const, runId: 'run-1', item: null, depth: 1 };
  const expiryOf = (outcome: unknown) =>
    (outcome as { request: PermissionRequest }).request.expiresAt.getTime() -
    PERMISSION_NOW.getTime();

  it('a question and a permission of a run wait the run’s ceiling, not a person’s — S-139, S-140', async () => {
    const module = aPermissionModule({ ...TEST_PERMISSION_SETTINGS, workflowTimeoutMs: LONG });
    const outcome = await module.request.execute({ ...aPermissionQuestion(), startedBy: ofRun });

    expect(outcome.kind).toBe('pending');
    expect(expiryOf(outcome)).toBe(LONG);
  });

  it('a person’s session keeps the timeouts it had; a run with no ceiling set takes them too — S-141', async () => {
    const module = aPermissionModule({ ...TEST_PERMISSION_SETTINGS, workflowTimeoutMs: LONG });
    const person = await module.request.execute({
      ...aPermissionQuestion(),
      startedBy: { kind: 'human' },
    });
    expect(expiryOf(person)).toBe(TEST_PERMISSION_SETTINGS.timeoutMs);

    const bare = await aPermissionModule().request.execute({
      ...aPermissionQuestion(),
      startedBy: ofRun,
    });
    expect(expiryOf(bare)).toBe(TEST_PERMISSION_SETTINGS.timeoutMs);
  });
});
