import type {
  WorkflowRun,
  WorkflowRunControlPayload,
  WorkflowRunDiffPayload,
  WorkflowRunFlowPayload,
  WorkflowRunLogPayload,
  WorkflowRunPagePayload,
} from '@remote-claude/contracts';

import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { CLOCK } from '@application/shared';
import {
  WorkflowItemControls,
  WorkflowRunControls,
  WorkflowRunEvidence,
  WorkflowRunGraphs,
  WorkflowRunReads,
  WorkflowRunRemediations,
  RunRetentionSweep,
  RUN_CONVERSATIONS,
} from '@application/workflow';
import type { RunConversations } from '@application/workflow';
import type { ControlOutcome, ItemControl, RunControl } from '@application/workflow';
import type { UserId } from '@domain/auth';
import type { Clock } from '@domain/shared';
import { CallingDevice } from '../devices/calling-device';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { OmitFromLog } from '@shared/logging/omit-from-log.decorator';
import {
  guidanceSchema,
  itemControlBodySchema,
  itemControlSchema,
  itemIndexSchema,
  remediationSchema,
  runDiffQuerySchema,
  runLogNameSchema,
  runControlSchema,
  runIdSchema,
  runLimitsSchema,
  runListSchema,
} from './workflow.dto';
import type {
  GuidanceDto,
  ItemControlBodyDto,
  RemediationDto,
  RunDiffQueryDto,
  RunLimitsDto,
  RunListDto,
} from './workflow.dto';
import { toRunRecord } from '@application/workflow';
import { toRunSummary } from '@application/workflow';
import { toRunGraphPayload } from './workflow.payload';

/**
 * The runs of the workflows (plan 32, B-23). Every route is the caller's and only theirs: a run of
 * somebody else answers `404`, as one that does not exist. The text of a remediation never reaches
 * the I/O log.
 */
@Controller('workflow-runs')
@UseGuards(BearerAuthGuard)
export class WorkflowRunController {
  constructor(
    @Inject(WorkflowRunRemediations) private readonly remediations: WorkflowRunRemediations,
    @Inject(WorkflowRunControls) private readonly controls: WorkflowRunControls,
    @Inject(WorkflowRunReads) private readonly reads: WorkflowRunReads,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(RunRetentionSweep) private readonly retention: RunRetentionSweep,
    @Inject(RUN_CONVERSATIONS) private readonly conversations: RunConversations,
    @Inject(WorkflowItemControls) private readonly items: WorkflowItemControls,
    @Inject(WorkflowRunEvidence) private readonly evidence: WorkflowRunEvidence,
    @Inject(WorkflowRunGraphs) private readonly drawings: WorkflowRunGraphs,
  ) {}

  /** The caller's runs, newest first (B-30) — what a screen reads, and reads again after reconnecting. */
  @Get()
  async list(
    @Query(new ZodPipe(runListSchema)) query: RunListDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunPagePayload> {
    const page = await this.reads.page({
      userId: userId.value,
      ...(query.workflowId === undefined ? {} : { workflowId: query.workflowId }),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.origin === undefined ? {} : { origin: query.origin }),
      cursor: query.cursor ?? null,
      limit: query.limit,
    });
    const now = this.clock.now();
    return { items: page.items.map((run) => toRunSummary(run, now)), nextCursor: page.nextCursor };
  }

  /**
   * The run drawn on the flow of the version it ran (plan 36, B-22): the state of each node for the
   * batch asked, or the current one. `404` for somebody else's, as for one that does not exist (S-113).
   */
  @Get(':id/graph')
  async graph(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @Query(new ZodPipe(runDiffQuerySchema)) query: RunDiffQueryDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunFlowPayload> {
    return toRunGraphPayload(await this.drawings.of(id, userId.value, query.item ?? null));
  }

  /** One run, whole, as run@1 (S-157): `404` for somebody else's, as for one that does not exist. */
  @Get(':id')
  async read(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRun> {
    const record = await this.withConversations(
      toRunRecord(await this.reads.one(id, userId.value), this.clock.now()),
    );
    // When the retention removes it, if soon — only here, never in an exported file (plan 33, D-28).
    const notice = await this.retention.noticeOf(id);
    return notice === null
      ? record
      : {
          ...record,
          retention: {
            leavesAt: notice.leavesAt?.toISOString() ?? null,
            leavesWithNextRun: notice.leavesWithNextRun,
          },
        };
  }

  /**
   * An imported run says, of each session, whether its conversation can be read here (plan 33,
   * B-17) — by what this installation has, never by the name of its agent. A native run is as it is.
   */
  private async withConversations(record: WorkflowRun): Promise<WorkflowRun> {
    if (record.origin !== 'imported') {
      return record;
    }
    const steps = await Promise.all(
      record.steps.map(async (step) =>
        step.session === null
          ? step
          : {
              ...step,
              session: {
                ...step.session,
                available:
                  step.session.conversation !== null &&
                  (await this.conversations.available(step.session.conversation)),
              },
            },
      ),
    );
    return { ...record, steps };
  }

  /** The record as `run@1` text, without the header of plan 33 (B-31, D-29): `404` as `read`. */
  @Get(':id/text')
  @Header('content-type', 'text/yaml; charset=utf-8')
  async text(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<string> {
    return this.reads.text(id, userId.value);
  }

  /**
   * A log the run kept — the output of a verification (plan 34, B-32, S-194): the text and whether
   * it was cut. `404 WORKFLOW_RUN_NOT_FOUND` as `read`; `404 WORKFLOW_EVIDENCE_NOT_FOUND` for a log
   * the run does not have. The I/O log never keeps an answer's body.
   */
  @Get(':id/logs/:name')
  async log(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @Param('name', new ZodPipe(runLogNameSchema)) name: string,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunLogPayload> {
    return this.evidence.log(id, userId.value, name);
  }

  /**
   * The diff of a batch (`?item=`), or of the whole branch of the run (plan 34, B-31, S-182, S-185):
   * `404 WORKFLOW_EVIDENCE_NOT_FOUND` when the run works outside git or left no commit there.
   */
  @Get(':id/diff')
  async diff(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @Query(new ZodPipe(runDiffQuerySchema)) query: RunDiffQueryDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunDiffPayload> {
    return this.evidence.diff(id, userId.value, query.item ?? null);
  }

  /**
   * A remediation of an open error (S-112…S-117): `202` with the run as it is now; `409` when the
   * error is no longer open, or does not offer the verb — with who remedied it.
   */
  @Post(':id/remediations')
  @HttpCode(202)
  @OmitFromLog('text')
  async remedy(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @Body(new ZodPipe(remediationSchema)) body: RemediationDto,
    @CallingDevice() installId: string | null,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunControlPayload> {
    const outcome = await this.remediations.apply({
      runId: id,
      userId: userId.value,
      error: body.error,
      action: body.action,
      ...(body.value === undefined ? {} : { value: body.value }),
      text: body.text ?? null,
      from: this.caller(id, userId, installId).from,
      // The remediations of the chained work (plan 34, B-16).
      ...(body.step === undefined ? {} : { step: body.step }),
      ...(body.item === undefined ? {} : { item: body.item }),
      ...(body.rule === undefined ? {} : { rule: body.rule }),
      ...(body.version === undefined ? {} : { version: body.version }),
    });
    return { run: toRunSummary(outcome.run, this.clock.now()), applied: outcome.applied };
  }

  /**
   * Orientation for the session in course (S-149): `202`; `409` when no session of the run is live.
   * The text never reaches the I/O log, nor the trail.
   */
  @Post(':id/guidance')
  @HttpCode(202)
  @OmitFromLog('text')
  async guide(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @Body(new ZodPipe(guidanceSchema)) body: GuidanceDto,
    @CallingDevice() installId: string | null,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunControlPayload> {
    return this.answer(
      await this.controls.guide(this.caller(id, userId, installId), body.text, body.target),
    );
  }

  /** New limits while the run goes (S-152): `202`; `400` past the installation's ceiling. */
  @Patch(':id/limits')
  @HttpCode(202)
  async limits(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @Body(new ZodPipe(runLimitsSchema)) body: RunLimitsDto,
    @CallingDevice() installId: string | null,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunControlPayload> {
    const changes = Object.fromEntries(
      Object.entries(body).filter(([, value]) => value !== undefined),
    );
    return this.answer(await this.controls.setLimits(this.caller(id, userId, installId), changes));
  }

  /**
   * A control of one batch (plan 34, B-17): skip, retry, take over, hand back — `202` with the run as
   * it is now; `404 WORKFLOW_ITEM_NOT_FOUND` for no batch at [index], `409
   * WORKFLOW_ITEM_STATE_CONFLICT` for a control that does not apply to where the batch is.
   */
  @Post(':id/items/:index/:control')
  @HttpCode(202)
  async itemControl(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @Param('index', new ZodPipe(itemIndexSchema)) index: number,
    @Param('control', new ZodPipe(itemControlSchema)) control: ItemControl,
    @Body(new ZodPipe(itemControlBodySchema)) body: ItemControlBodyDto,
    @CallingDevice() installId: string | null,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunControlPayload> {
    const options = { revertCommit: body.revertCommit === true };
    const caller = this.caller(id, userId, installId);
    return this.answer(await this.items.apply(caller, index, control, options));
  }

  /**
   * Pause, resume, stop, abort, continue (S-146…S-151): `202` with the run as it is now — `applied:
   * false` when it was in that state already —; `409` when the control does not apply to its state.
   */
  @Post(':id/:control')
  @HttpCode(202)
  async control(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @Param('control', new ZodPipe(runControlSchema)) control: RunControl,
    @CallingDevice() installId: string | null,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunControlPayload> {
    return this.answer(await this.controls.apply(this.caller(id, userId, installId), control));
  }

  private caller(
    runId: string,
    userId: UserId,
    installId: string | null,
  ): { runId: string; userId: string; from: 'web' | 'mobile' } {
    return { runId, userId: userId.value, from: installId === null ? 'web' : 'mobile' };
  }

  private answer(outcome: ControlOutcome): WorkflowRunControlPayload {
    return { run: toRunSummary(outcome.run, this.clock.now()), applied: outcome.applied };
  }
}
