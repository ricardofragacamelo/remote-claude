import type {
  DecisionBatchResultPayload,
  DecisionPagePayload,
  DecisionViewPayload,
} from '@remote-claude/contracts';

import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import {
  AnswerDecisionBatchUseCase,
  AnswerDecisionUseCase,
  MarkDecisionSeenUseCase,
  ReadDecisionsUseCase,
} from '@application/decision';
import type { DecisionAnswerer } from '@application/decision';
import { ResolveDeviceUseCase } from '@application/auth';
import type { UserId } from '@domain/auth';
import { APP_CONFIG } from '@infra/config/environment';
import type { AppConfig } from '@infra/config/environment';
import { clientAddress } from '@infra/websocket/client-address';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { OmitFromLog } from '@shared/logging/omit-from-log.decorator';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { CallingDevice } from '../devices/calling-device';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import {
  answerDecisionBatchSchema,
  answerDecisionSchema,
  answersOf,
  decisionIdSchema,
  listDecisionsSchema,
  toBatchPayload,
  toDecisionPagePayload,
} from './decision.dto';
import { toDecisionPayload } from '../../decision.payload';
import type { AnswerDecisionBatchDto, AnswerDecisionDto, ListDecisionsDto } from './decision.dto';

/**
 * The decision box (plan 31, B-08). Every route is the caller's and only theirs.
 *
 * Answering passes the device fence first — the same as `permission.resolve`: a browser answers, a
 * device only registered does not (D-06). The answers never reach the log: the edge says ids, states
 * and counts (S-49).
 */
@Controller('decisions')
@UseGuards(BearerAuthGuard)
export class DecisionController {
  constructor(
    @Inject(ReadDecisionsUseCase) private readonly read: ReadDecisionsUseCase,
    @Inject(AnswerDecisionUseCase) private readonly answer: AnswerDecisionUseCase,
    @Inject(AnswerDecisionBatchUseCase) private readonly batch: AnswerDecisionBatchUseCase,
    @Inject(MarkDecisionSeenUseCase) private readonly seen: MarkDecisionSeenUseCase,
    @Inject(ResolveDeviceUseCase) private readonly devices: ResolveDeviceUseCase,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  /** What waits — in the order of the box — or what was closed recently. */
  @Get()
  async list(
    @Query(new ZodPipe(listDecisionsSchema)) query: ListDecisionsDto,
    @CurrentUser() userId: UserId,
  ): Promise<DecisionPagePayload> {
    const listing =
      query.status === 'open'
        ? await this.read.open(userId)
        : await this.read.recent(userId, query.cursor ?? null);

    this.logger.debug(
      {
        op: 'decision.list',
        layer: 'adapter',
        module: 'decision',
        status: query.status,
        items: listing.items.length,
        open: listing.open,
      },
      'decision box read',
    );

    return toDecisionPagePayload(listing);
  }

  /** "Accept every recommendation" (D-14): each decision on its own. Before `:id`, as a literal. */
  @Post('answer-batch')
  @HttpCode(200)
  async answerBatch(
    @Body(new ZodPipe(answerDecisionBatchSchema)) body: AnswerDecisionBatchDto,
    @CurrentUser() userId: UserId,
    @CallingDevice() installId: string | null,
    @Req() request: Request,
  ): Promise<DecisionBatchResultPayload> {
    const answerer = await this.answerer(userId, installId, request);
    const outcomes = await this.batch.execute(body.ids, answerer);

    this.logger.debug(
      {
        op: 'decision.answerBatch',
        layer: 'adapter',
        module: 'decision',
        asked: body.ids.length,
        answered: outcomes.filter((outcome) => outcome.outcome === 'answered').length,
      },
      'decisions answered in a batch',
    );

    return toBatchPayload(outcomes);
  }

  @Get(':id')
  async one(
    @Param('id', new ZodPipe(decisionIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<DecisionViewPayload> {
    return toDecisionPayload(await this.read.one(userId, id));
  }

  @Post(':id/answer')
  @HttpCode(200)
  @OmitFromLog('answers')
  async answerOne(
    @Param('id', new ZodPipe(decisionIdSchema)) id: string,
    @Body(new ZodPipe(answerDecisionSchema)) body: AnswerDecisionDto,
    @CurrentUser() userId: UserId,
    @CallingDevice() installId: string | null,
    @Req() request: Request,
  ): Promise<DecisionViewPayload> {
    const answerer = await this.answerer(userId, installId, request);
    const view = await this.answer.execute({ decisionId: id, answers: answersOf(body), answerer });

    this.logger.debug(
      {
        op: 'decision.answer',
        layer: 'adapter',
        module: 'decision',
        decisionId: id,
        from: answerer.from,
        questions: body.answers.length,
      },
      'decision answered',
    );

    return toDecisionPayload(view);
  }

  /** "Seen" (D-11): `204`, idempotent; on a projected request, nothing (D-24). */
  @Post(':id/seen')
  @HttpCode(204)
  async markSeen(
    @Param('id', new ZodPipe(decisionIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<void> {
    await this.seen.execute(userId, id);
  }

  /**
   * Who answers, after the device fence: no installation is a browser, the only other client there is.
   *
   * @throws {import('@domain/auth').DeviceNotRegisteredError} a device that may not decide
   * @throws {import('@domain/auth').DeviceRevokedError} a revoked one
   */
  private async answerer(
    userId: UserId,
    installId: string | null,
    request: Request,
  ): Promise<DecisionAnswerer> {
    const device = await this.devices.ensureCanDecide(userId, installId);

    return {
      userId,
      from: installId === null ? 'web' : 'mobile',
      deviceId: device?.id ?? null,
      address: clientAddress(
        request.socket.remoteAddress ?? null,
        request.headers['x-forwarded-for'],
        this.config.websocket.trustedProxies,
      ),
    };
  }
}
