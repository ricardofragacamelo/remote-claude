import { describe, expect, it, vi } from 'vitest';
import type { EventEmitter2 } from '@nestjs/event-emitter';

import {
  AnnounceDecisions,
  ProjectPermissionRequests,
} from '@adapter/outbound/decision/decision.listeners';
import {
  DECISION_ANSWERED,
  DECISION_OPENED,
  DECISION_REMINDED,
  DECISION_SUPERSEDED,
  EmitterDecisionEvents,
} from '@adapter/outbound/decision/emitter-decision.events';
import { RegistryPendingPermissions } from '@adapter/outbound/decision/registry-pending-permissions';
import { NotifyOnDecision } from '@adapter/outbound/notification/decision-notification.listener';
import {
  FollowDecisionsUseCase,
  ProjectPermissionsUseCase,
  projectedView,
  viewOf,
} from '@application/decision';
import type { NotifyDecisionUseCase } from '@application/notification';
import type { PermissionRequest } from '@domain/permission';
import { aDecision, aPendingPermission } from '../../../../support/builders/decision.builder';
import {
  PERMISSION_OWNER,
  aPermissionModule,
  aPermissionQuestion,
} from '../../../../support/builders/permission.builder';
import { RecordingDecisionEvents } from '../../../../support/fakes/recording-decision-events';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../../support/fakes/sequential-ids';

/** The listener does not wait, so a test lets the microtask queue drain. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** A pending request of a session, asked through the permission module as the product asks it. */
async function asked(requestId = 'request-1'): Promise<{
  readonly request: PermissionRequest;
  readonly module: ReturnType<typeof aPermissionModule>;
}> {
  const module = aPermissionModule();
  void module.request.execute(aPermissionQuestion({ requestId }));
  await Promise.resolve();
  const request = module.registry.find(requestId);
  if (request === null) {
    throw new Error('not asked');
  }
  return { request, module };
}

describe('the bus of the box — EmitterDecisionEvents', () => {
  it('publishes each fact under its name, and swallows a consumer that threw', () => {
    const emitted: [string, unknown][] = [];
    const logger = new RecordingLogger();
    const emitter = {
      emit: (name: string, payload: unknown) => {
        emitted.push([name, payload]);
        if (name === DECISION_REMINDED) {
          throw new Error('a consumer failed');
        }
        return true;
      },
    } as unknown as EventEmitter2;
    const events = new EmitterDecisionEvents(emitter, logger.logger);
    const view = viewOf(aDecision());

    events.opened(view);
    events.answered(view);
    events.superseded(view);
    events.reminded(view, 2);

    expect(emitted.map(([name]) => name)).toEqual([
      DECISION_OPENED,
      DECISION_ANSWERED,
      DECISION_SUPERSEDED,
      DECISION_REMINDED,
    ]);
    expect(emitted[3]?.[1]).toEqual({ decision: view, step: 2 });
    expect(logger.withOp('decision.publish').at(-1)).toMatchObject({ level: 'error' });
    expect(JSON.stringify(logger.lines)).not.toContain('Pick a way');
  });
});

describe('the projection of the requests — ProjectPermissionRequests, B-07', () => {
  it('opens on a request, answers on a person, supersedes on the deadline; ignores what was never asked', async () => {
    const { request, module } = await asked();
    const events = new RecordingDecisionEvents();
    const logger = new RecordingLogger();
    const listener = new ProjectPermissionRequests(
      new ProjectPermissionsUseCase(events),
      60_000,
      logger.logger,
    );

    listener.requested({ request });
    listener.resolved({ request });
    await module.resolve.execute({
      requestId: request.id,
      decision: 'allow',
      reason: null,
      scope: null,
      reach: null,
      answers: null,
      userId: PERMISSION_OWNER,
      resolvedFrom: 'mobile',
      resolvedByDeviceId: 'dev-1',
      resolvedFromAddress: null,
      watchesSession: () => true,
    });
    listener.resolved({ request: module.registry.find(request.id) as PermissionRequest });

    expect(events.published.map((entry) => [entry.event, entry.decision.source])).toEqual([
      ['opened', 'permission'],
      ['answered', 'permission'],
    ]);
    expect(events.published[1]?.decision).toMatchObject({
      answeredFrom: 'mobile',
      answeredByDeviceId: 'dev-1',
    });
  });

  it('logs a projection that failed, and throws nothing at the bus', async () => {
    const { request } = await asked();
    const logger = new RecordingLogger();
    const project = {
      requested: () => {
        throw new Error('broken');
      },
    } as unknown as ProjectPermissionsUseCase;

    new ProjectPermissionRequests(project, 60_000, logger.logger).requested({ request });

    expect(logger.withOp('decision.project')).toEqual([expect.objectContaining({ level: 'warn' })]);
  });
});

describe('the pending requests, read from the registry — RegistryPendingPermissions', () => {
  it('projects the pending ones of a person and finds one, never a settled one', async () => {
    const { request, module } = await asked();
    const pending = new RegistryPendingPermissions(module.registry, 60_000);

    expect(pending.pendingOf(PERMISSION_OWNER.value).map((one) => one.requestId)).toEqual([
      request.id,
    ]);
    expect(pending.find(request.id)).toMatchObject({
      kind: 'permission',
      sessionId: request.sessionId.value,
      payload: { requestId: request.id },
    });
    expect(pending.find('nope')).toBeNull();
    expect(pending.pendingOf('auth|stranger')).toEqual([]);
  });
});

describe('the lifetime of a rule, read in force — ADR-033, S-71', () => {
  it('projects a pending request with the lifetime of now', async () => {
    const { request, module } = await asked();
    const permission = { ruleLifetimeMs: 60_000 };
    const pending = new RegistryPendingPermissions(module.registry, permission);
    const atOneMinute = new RegistryPendingPermissions(module.registry, 60_000).find(request.id);
    const atOneDay = new RegistryPendingPermissions(module.registry, 86_400_000).find(request.id);

    expect(atOneMinute).not.toEqual(atOneDay);
    expect(pending.find(request.id)).toEqual(atOneMinute);

    permission.ruleLifetimeMs = 86_400_000;

    expect(pending.find(request.id)).toEqual(atOneDay);
  });

  it('projects a request as it is asked with the lifetime of now', async () => {
    const { request } = await asked();
    const permission = { ruleLifetimeMs: 60_000 };
    const live = new RecordingDecisionEvents();
    const fixed = new RecordingDecisionEvents();
    const listener = new ProjectPermissionRequests(
      new ProjectPermissionsUseCase(live),
      permission,
      new RecordingLogger().logger,
    );

    permission.ruleLifetimeMs = 86_400_000;
    listener.requested({ request });
    new ProjectPermissionRequests(
      new ProjectPermissionsUseCase(fixed),
      86_400_000,
      new RecordingLogger().logger,
    ).requested({ request });

    const stale = new RecordingDecisionEvents();
    new ProjectPermissionRequests(
      new ProjectPermissionsUseCase(stale),
      60_000,
      new RecordingLogger().logger,
    ).requested({ request });

    expect(live.published).toHaveLength(1);
    expect(live.published[0]?.decision.request).toEqual(fixed.published[0]?.decision.request);
    expect(live.published[0]?.decision.request).not.toEqual(stale.published[0]?.decision.request);
  });
});

describe('telling the follows — AnnounceDecisions', () => {
  it('announces each change, and logs how many it told', () => {
    const follows = new FollowDecisionsUseCase(new SequentialIds());
    const logger = new RecordingLogger();
    const announce = new AnnounceDecisions(follows, logger.logger);
    const view = viewOf(aDecision());

    announce.opened(view);
    announce.answered(view);
    announce.superseded(view);

    expect(logger.withOp('decision.follow').map((line) => line['change'])).toEqual([
      'opened',
      'answered',
      'superseded',
    ]);
  });
});

describe('the push of a decision — NotifyOnDecision, B-10', () => {
  function aListener(fail = false) {
    const logger = new RecordingLogger();
    const act = vi.fn(() =>
      fail ? Promise.reject(new Error('down')) : Promise.resolve('announced'),
    );
    const notify = { opened: act, closedDecision: act, reminded: act };
    return {
      logger,
      act,
      listener: new NotifyOnDecision(notify as unknown as NotifyDecisionUseCase, logger.logger),
    };
  }

  it('announces, withdraws and reminds an opened decision; never a projected one', async () => {
    const { listener, act, logger } = aListener();
    const view = viewOf(aDecision());

    listener.opened(view);
    listener.answered(view);
    listener.superseded(view);
    listener.reminded({ decision: view, step: 1 });
    listener.opened(projectedView(aPendingPermission()));
    await settle();

    expect(act).toHaveBeenCalledTimes(4);
    expect(logger.withOp('push.send').map((line) => line['what'])).toEqual([
      'opened',
      'closed',
      'closed',
      'reminded',
    ]);
  });

  it('warns of a push that failed, and throws nothing at the bus', async () => {
    const { listener, logger } = aListener(true);

    listener.opened(viewOf(aDecision()));
    await settle();

    expect(logger.withOp('push.send')).toEqual([expect.objectContaining({ level: 'warn' })]);
  });
});
