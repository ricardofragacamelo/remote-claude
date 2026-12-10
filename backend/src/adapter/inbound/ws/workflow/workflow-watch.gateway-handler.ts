import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { z } from 'zod';

import { CLOCK } from '@application/shared';
import { WorkflowRunWatchers } from '@application/workflow';
import type { StoredRun, WorkflowRunRepository } from '@application/workflow';
import type { Clock } from '@domain/shared';
import { WorkflowRunForbiddenError, WorkflowRunNotFoundError } from '@domain/workflow';
import { ConnectionRegistry } from '@infra/websocket/connection-registry';
import { FrameBuilder } from '@infra/websocket/frame-builder';
import { SessionHub } from '@infra/websocket/session-hub';
import { RateLimitedError } from '@shared/errors/rate-limited.error';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { WORKFLOW_RUN_CHANGED } from '@adapter/outbound/workflow/run-engine.adapters';
import type { WorkflowRunChangedEvent } from '@adapter/outbound/workflow/run-engine.adapters';
import {
  WORKFLOW_DEFINITION_CHANGED,
  WORKFLOW_RUN_IMPORTED,
} from '@adapter/outbound/workflow/workflow-observers';
import type {
  WorkflowDefinitionChangedEvent,
  WorkflowRunImportedEvent,
} from '@adapter/outbound/workflow/workflow-observers';
import { toRunError, toRunItem, toRunRemediation, toRunStep } from '@application/workflow';
import { toRunSummary } from '@application/workflow';
import { ContractCommandHandler } from '../contract-command.gateway-handler';
import { payloadOf } from '../frame-payload';
import { NumberedStream } from '../numbered-stream';
import type { WsCommandContext, WsCommandHandler, WsCommandOutcome } from '../ws-command';

/** How many watches of runs one connection holds at once. */
export const WORKFLOW_WATCHES_PER_CONNECTION = 8;

/** The payloads of the `workflow.*` commands, as the contract declares them. */
export const workflowWatchSchemas = {
  watch: z.object({ runId: z.string().min(1).max(128).optional() }),
  unwatch: z.object({ watchId: z.string().min(1).max(128) }),
};

/**
 * What the runs of the watches hear (plan 32, B-30): each transition of a run, to every watch of it —
 * on the run, or on every run of its owner — on the connection's own `seq`, with the piece of the
 * record that changed in the shape of run@1, for the client to apply without reading again
 * (S-154). Nothing is replayed: a client that reconnects reads the run again (S-157).
 */
@Injectable()
export class WorkflowWatchHub {
  private readonly streams = new Map<string, NumberedStream>();

  constructor(
    @Inject(WorkflowRunWatchers) private readonly watchers: WorkflowRunWatchers,
    @Inject(ConnectionRegistry) private readonly registry: ConnectionRegistry,
    @Inject(FrameBuilder) private readonly frames: FrameBuilder,
    @Inject(SessionHub) private readonly hub: SessionHub,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  watch(connectionId: string, userId: string, runId: string | null): string {
    const watchId = randomUUID();
    this.watchers.watch(connectionId, watchId, userId, runId);
    if (!this.streams.has(connectionId)) {
      this.streams.set(
        connectionId,
        new NumberedStream(connectionId, {
          registry: this.registry,
          frames: this.frames,
          hub: this.hub,
        }),
      );
    }
    return watchId;
  }

  unwatch(connectionId: string, watchId: string): boolean {
    const known = this.watchers.unwatch(connectionId, watchId);
    if (this.watchers.countOf(connectionId) === 0) {
      this.streams.delete(connectionId);
    }
    return known;
  }

  /** The connection went: its watches go with it — how many there were. */
  release(connectionId: string): number {
    this.streams.delete(connectionId);
    return this.watchers.drop(connectionId);
  }

  countOf(connectionId: string): number {
    return this.watchers.countOf(connectionId);
  }

  @OnEvent(WORKFLOW_RUN_CHANGED)
  changed(event: WorkflowRunChangedEvent): void {
    const { run } = event;
    for (const watch of this.watchers.watchesOf(run.userId, run.id)) {
      const stream = this.streams.get(watch.connectionId);
      if (stream !== undefined) {
        const sent = this.deliver(stream, watch.watchId, event);
        this.logger.debug(
          {
            op: 'workflow.watch',
            layer: 'adapter',
            connectionId: watch.connectionId,
            watchId: watch.watchId,
            runId: run.id,
            status: run.status,
            sent,
          },
          'a change of a run sent to a watch',
        );
      }
    }
  }

  /** A run of a user came in a package: every watch of all their runs hears it (plan 33, B-15). */
  @OnEvent(WORKFLOW_RUN_IMPORTED)
  runImported(event: WorkflowRunImportedEvent): void {
    const run = toRunSummary(event.run, this.clock.now());
    this.toEveryRunOf(
      event.userId,
      'workflow.runImported',
      { run },
      { runId: run.id },
      'an imported run sent to a watch',
    );
  }

  /** A workflow of a user changed: every watch of all their runs hears it (B-30). */
  @OnEvent(WORKFLOW_DEFINITION_CHANGED)
  definitionChanged(event: WorkflowDefinitionChangedEvent): void {
    const { workflowId, change, version } = event;
    this.toEveryRunOf(
      event.userId,
      'workflow.definitionChanged',
      { workflowId, change, version },
      { workflowId, change },
      'a change of a workflow sent to a watch',
    );
  }

  /** [payload] as [type] to every watch of all the runs of [userId], each sending logged. */
  private toEveryRunOf(
    userId: string,
    type: Parameters<NumberedStream['send']>[0],
    payload: Readonly<Record<string, unknown>>,
    logged: Readonly<Record<string, unknown>>,
    message: string,
  ): void {
    for (const watch of this.watchers.everyRunOf(userId)) {
      const seq = this.streams
        .get(watch.connectionId)
        ?.send(type, { watchId: watch.watchId, ...payload });
      this.logger.debug(
        {
          op: 'workflow.watch',
          layer: 'adapter',
          connectionId: watch.connectionId,
          watchId: watch.watchId,
          ...logged,
          seq: seq ?? null,
        },
        message,
      );
    }
  }

  /** The run, the entries the transition wrote with the errors they raised, and the control it applied. */
  private deliver(stream: NumberedStream, watchId: string, event: WorkflowRunChangedEvent): number {
    const { run } = event;
    let sent = 0;
    const send = (type: string, payload: Readonly<Record<string, unknown>>): void => {
      sent += stream.send(type, payload) === null ? 0 : 1;
    };
    send('workflow.runUpdated', { watchId, run: toRunSummary(run, this.clock.now()) });
    for (const entry of entriesOf(run, event.steps)) {
      send('workflow.stepUpdated', { watchId, runId: run.id, step: toRunStep(entry) });
      const error = toRunError(entry.error);
      if (error?.open === true) {
        send('workflow.errorRaised', { watchId, runId: run.id, seq: entry.seq, error });
      }
    }
    for (const item of itemsOf(run, event.items ?? [])) {
      send('workflow.itemUpdated', { watchId, runId: run.id, item: toRunItem(item) });
    }
    const remediation = run.remediations.at(-1);
    if (event.remediation && remediation !== undefined) {
      send('workflow.remediationApplied', {
        watchId,
        runId: run.id,
        remediation: toRunRemediation(remediation),
      });
    }
    return sent;
  }
}

/** The batches a transition added or moved, as they are after it. */
function itemsOf(
  run: StoredRun,
  touched: readonly { readonly loopSeq: number; readonly index: number }[],
): StoredRun['items'] {
  return run.items.filter((item) =>
    touched.some((key) => key.loopSeq === item.loopSeq && key.index === item.index),
  );
}

function entriesOf(run: StoredRun, seqs: readonly number[]): StoredRun['steps'] {
  return run.steps.filter((entry) => seqs.includes(entry.seq));
}

/**
 * `workflow.watch { runId? }` (plan 32, B-30): one run of the caller's — another person's is
 * `FORBIDDEN` (S-156) —, or every run of theirs without one (S-155). The ack names the watch; no
 * replay follows it.
 */
export class WorkflowWatchHandler implements WsCommandHandler {
  readonly type = 'workflow.watch';

  /** @param deps the hub of the watches, the runs to check the owner of, and the log */
  constructor(
    private readonly deps: {
      readonly hub: WorkflowWatchHub;
      readonly runs: WorkflowRunRepository;
      readonly logger: Logger;
    },
  ) {}

  async handle(context: WsCommandContext): Promise<WsCommandOutcome> {
    const { hub, logger } = this.deps;
    if (hub.countOf(context.connectionId) >= WORKFLOW_WATCHES_PER_CONNECTION) {
      throw new RateLimitedError('workflowWatch', WORKFLOW_WATCHES_PER_CONNECTION, 1);
    }
    const command = payloadOf(context.frame, workflowWatchSchemas.watch);
    const runId = command.runId ?? null;
    if (runId !== null) {
      await this.ownRun(runId, context.userId.value);
    }
    const watchId = hub.watch(context.connectionId, context.userId.value, runId);
    logger.debug(
      {
        op: 'workflow.watch',
        layer: 'adapter',
        connectionId: context.connectionId,
        watchId,
        runId,
      },
      'runs watched',
    );
    return {
      ack: { type: 'workflow.watching', payload: { watchId } },
      then: [],
      publish: () => {},
    };
  }

  /** @throws when the run does not exist, or is somebody else's */
  private async ownRun(runId: string, userId: string): Promise<void> {
    const run = await this.deps.runs.read(runId, null);
    if (run === null) {
      throw new WorkflowRunNotFoundError(runId);
    }
    if (run.userId !== userId) {
      throw new WorkflowRunForbiddenError(runId);
    }
  }
}

/** `workflow.unwatch { watchId }`: idempotent — a watch already gone is acknowledged all the same (S-158). */
export function workflowUnwatchHandler(
  hub: WorkflowWatchHub,
  logger: Logger,
): ContractCommandHandler<z.infer<typeof workflowWatchSchemas.unwatch>> {
  return new ContractCommandHandler(
    'workflow.unwatch',
    workflowWatchSchemas.unwatch,
    (command, context) => {
      const known = hub.unwatch(context.connectionId, command.watchId);
      logger.debug(
        {
          op: 'workflow.watch',
          layer: 'adapter',
          connectionId: context.connectionId,
          watchId: command.watchId,
          known,
        },
        'runs unwatched',
      );
    },
  );
}
