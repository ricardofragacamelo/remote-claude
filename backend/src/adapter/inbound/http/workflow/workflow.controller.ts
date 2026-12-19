import type {
  WorkflowDetailPayload,
  WorkflowListPayload,
  WorkflowPausePayload,
  WorkflowRunStartedPayload,
  WorkflowDryRunResultPayload,
  WorkflowScopePayload,
  WorkflowValidationPayload,
  WorkflowVersionDetailPayload,
  WorkflowVersionListPayload,
} from '@remote-claude/contracts';

import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { preferredLanguage } from '@shared/i18n/document-translator';
import {
  AnswerConflicts,
  WorkflowDefinitions,
  WorkflowDrawings,
  WorkflowDryRuns,
  WorkflowScopes,
  WorkflowScheduleReads,
  WorkflowManualRuns,
} from '@application/workflow';
import type { UserId } from '@domain/auth';
import { WorkflowVersionRequiredError } from '@domain/workflow';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { OmitFromLog } from '@shared/logging/omit-from-log.decorator';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { CallingDevice, callingFrom } from '../devices/calling-device';
import {
  activationSchema,
  dryRunSchema,
  manualRunSchema,
  pauseSchema,
  scopeSchema,
  versionNumberSchema,
  versionOfIfMatch,
  workflowIdSchema,
  workflowTextSchema,
} from './workflow.dto';
import type {
  ActivationDto,
  DryRunDto,
  ManualRunDto,
  PauseDto,
  ScopeDto,
  WorkflowTextDto,
} from './workflow.dto';
import {
  toCheckPayload,
  toDryRunPayload,
  toDetailPayload,
  toListPayload,
  toScopePayload,
  toVersionListPayload,
  toVersionPayload,
} from './workflow.payload';

/**
 * The definitions of the workflows (plan 32, B-14). Every route is the caller's and only theirs: a
 * workflow of somebody else answers `404`, as one that does not exist (S-59). The text of a workflow
 * never reaches the I/O log.
 */
@Controller('workflows')
@UseGuards(BearerAuthGuard)
export class WorkflowController {
  constructor(
    @Inject(WorkflowDefinitions) private readonly definitions: WorkflowDefinitions,
    @Inject(WorkflowManualRuns) private readonly runs: WorkflowManualRuns,
    // Plan 35, D-11: the workflows that wanted the same question, for the list to mark them.
    @Inject(AnswerConflicts) private readonly conflicts: AnswerConflicts,
    // Plan 36, B-06: the graph each answer of a text or a version carries.
    @Inject(WorkflowDrawings) private readonly drawings: WorkflowDrawings,
    // Plan 36, B-20: a run of the flow with no effect at all.
    @Inject(WorkflowDryRuns) private readonly dryRuns: WorkflowDryRuns,
    // Plan 37, B-14: when each scheduled workflow fires, and the times it missed.
    @Inject(WorkflowScheduleReads) private readonly schedules: WorkflowScheduleReads,
    // Plan 42, B-04: what a step may read.
    @Inject(WorkflowScopes) private readonly scopes: WorkflowScopes,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @Get()
  async list(@CurrentUser() userId: UserId): Promise<WorkflowListPayload> {
    const [list, schedules] = await Promise.all([
      this.definitions.list(userId.value),
      this.schedules.ofUser(userId.value),
    ]);
    return toListPayload(list, (id) => this.conflicts.of(id), schedules);
  }

  /** A new workflow, version 1, inactive — invalid is saved and marked (D-10). */
  @Post()
  @OmitFromLog('yaml')
  async create(
    @Body(new ZodPipe(workflowTextSchema)) body: WorkflowTextDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowDetailPayload> {
    const created = await this.definitions.create(userId.value, body.yaml);
    return toDetailPayload(created, this.drawings.ofVersion(created.latest));
  }

  /** What the validation finds, with nothing saved (S-66). */
  @Post('validate')
  @HttpCode(200)
  @OmitFromLog('yaml')
  async validate(
    @Body(new ZodPipe(workflowTextSchema)) body: WorkflowTextDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowValidationPayload> {
    const check = await this.definitions.validate(userId.value, body.yaml);
    return toCheckPayload(check, this.drawings.ofCheck(check));
  }

  /**
   * What a step of the text on the editor may read (plan 42, B-04, D-03): nothing saved. The log says
   * the step and how many values, never the text (S-30).
   */
  @Post('scope')
  @HttpCode(200)
  @OmitFromLog('yaml')
  scope(@Body(new ZodPipe(scopeSchema)) body: ScopeDto): WorkflowScopePayload {
    const answer = this.scopes.of(body.yaml, body.step);
    this.logger.debug(
      {
        op: 'workflow.scope',
        layer: 'adapter',
        step: answer.step,
        count: answer.items.length,
        sketch: answer.sketch,
      },
      'workflow scope read',
    );
    return toScopePayload(answer);
  }

  /** The global switch (D-15). */
  @Put('pause')
  async pause(
    @Body(new ZodPipe(pauseSchema)) body: PauseDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowPausePayload> {
    return this.definitions.setPaused(userId.value, body.paused);
  }

  @Get(':id')
  async read(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowDetailPayload> {
    const workflow = await this.definitions.read(id, userId.value);
    return toDetailPayload(
      workflow,
      this.drawings.ofVersion(workflow.latest),
      await this.schedules.of(id, userId.value),
    );
  }

  /** The next version — `If-Match` names the one the client read (D-03, S-49, S-51). */
  @Put(':id')
  @OmitFromLog('yaml')
  async save(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @Body(new ZodPipe(workflowTextSchema)) body: WorkflowTextDto,
    @Headers('if-match') ifMatch: string | undefined,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowDetailPayload> {
    const expected = versionOfIfMatch(ifMatch);
    if (expected === undefined) {
      throw new InputValidationError([{ field: 'If-Match', rule: 'version' }]);
    }
    if (expected === null) {
      throw new WorkflowVersionRequiredError(id);
    }
    const { workflow } = await this.definitions.save(id, userId.value, body.yaml, expected);
    return toDetailPayload(workflow, this.drawings.ofVersion(workflow.latest));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<void> {
    await this.definitions.remove(id, userId.value);
  }

  @Get(':id/versions')
  async versions(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowVersionListPayload> {
    const { versions, active, runs } = await this.definitions.versions(id, userId.value);
    return toVersionListPayload(versions, active, runs);
  }

  @Get(':id/versions/:number')
  async version(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @Param('number', new ZodPipe(versionNumberSchema)) number: number,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowVersionDetailPayload> {
    const version = await this.definitions.version(id, userId.value, number);
    return toVersionPayload(version, this.drawings.ofVersion(version));
  }

  /** Version [number] again, as the next one (§18). */
  @Post(':id/versions/:number/restore')
  @HttpCode(200)
  async restore(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @Param('number', new ZodPipe(versionNumberSchema)) number: number,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowDetailPayload> {
    const { workflow } = await this.definitions.restore(id, userId.value, number);
    return toDetailPayload(workflow, this.drawings.ofVersion(workflow.latest));
  }

  /**
   * Runs it by hand (S-77): `202` with the run — or the trigger held while the switch is on (D-18).
   * The inputs never reach the I/O log.
   */
  @Post(':id/runs')
  @HttpCode(202)
  @OmitFromLog('inputs')
  async run(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @Body(new ZodPipe(manualRunSchema)) body: ManualRunDto,
    @CallingDevice() installId: string | null,
    @CurrentUser() userId: UserId,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<WorkflowRunStartedPayload> {
    // The language of the click is what the run's generated text is written in (plan 37, D-28).
    return this.runs.start(
      id,
      userId.value,
      body.inputs,
      callingFrom(installId),
      preferredLanguage(acceptLanguage),
    );
  }

  /**
   * The flow walked with no effect (plan 36, B-20; S-97): no session, no notice, no run, no trail.
   * The text and the inputs never reach the I/O log.
   */
  @Post(':id/dry-run')
  @HttpCode(200)
  @OmitFromLog('yaml', 'inputs')
  async dryRun(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @Body(new ZodPipe(dryRunSchema)) body: DryRunDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowDryRunResultPayload> {
    const result = await this.dryRuns.run(id, userId.value, body);
    return toDryRunPayload(result);
  }

  /** Turns on the version reviewed — the hash of its text says which (S-60…S-62). */
  @Post(':id/activation')
  @HttpCode(200)
  async activate(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @Body(new ZodPipe(activationSchema)) body: ActivationDto,
    @CurrentUser() userId: UserId,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<WorkflowDetailPayload> {
    // The language of whoever activates is what a run nobody starts by hand writes in (D-28).
    const workflow = await this.definitions.activate(
      id,
      userId.value,
      body.version,
      body.contentHash,
      preferredLanguage(acceptLanguage),
    );
    // A version with a `schedule` comes back with the time it fires next (plan 37, B-14).
    return toDetailPayload(workflow, undefined, await this.schedules.of(id, userId.value));
  }

  /** Turns it off; twice is `204` both times, and the second writes nothing (S-64). */
  @Delete(':id/activation')
  @HttpCode(204)
  async deactivate(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<void> {
    await this.definitions.deactivate(id, userId.value);
  }
}
