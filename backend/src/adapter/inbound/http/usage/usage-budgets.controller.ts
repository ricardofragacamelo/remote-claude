import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import type {
  UsageBudgetAlertListPayload,
  UsageBudgetAlertViewPayload,
  UsageBudgetListPayload,
  UsageBudgetStatusPayload,
  UsageBudgetViewPayload,
} from '@remote-claude/contracts';

import { BudgetStatusUseCases, ManageBudgetsUseCase } from '@application/usage';
import type { AlertView, BudgetDraft } from '@application/usage';
import type { UserId } from '@domain/auth';
import { budgetAmountText, budgetTarget, UsageNotFoundError, UsdAmount } from '@domain/usage';
import type { Budget, BudgetUnit } from '@domain/usage';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { alertsQuerySchema, createBudgetSchema, updateBudgetSchema } from './usage-budgets.dto';
import type { AlertsQuery, CreateBudgetBody, UpdateBudgetBody } from './usage-budgets.dto';

/** A limit as typed, in units of [unit]: nano-dollars or tokens. */
function unitsOf(text: string, unit: BudgetUnit): bigint {
  return unit === 'usd' ? (UsdAmount.parse(text)?.nanos ?? 0n) : BigInt(text);
}

const textOf = budgetAmountText;

export function budgetPayload(budget: Budget): UsageBudgetViewPayload {
  return {
    id: budget.id,
    ...budgetTarget(budget),
    limit: textOf(budget.limit, budget.unit),
    thresholds: [...budget.thresholds],
    mode: budget.mode,
    push: budget.push,
    createdAt: budget.createdAt.toISOString(),
    updatedAt: budget.updatedAt.toISOString(),
    deletedAt: budget.deletedAt?.toISOString() ?? null,
  };
}

function alertPayload(view: AlertView): UsageBudgetAlertViewPayload {
  return {
    id: view.alert.id,
    budget: budgetPayload(view.budget),
    threshold: view.alert.threshold,
    spent: textOf(view.alert.spent, view.budget.unit),
    limit: textOf(view.alert.limit, view.budget.unit),
    periodStart: view.alert.periodStart.toISOString(),
    createdAt: view.alert.createdAt.toISOString(),
    seenAt: view.alert.seenAt?.toISOString() ?? null,
  };
}

/**
 * The caller's budgets, their standing and their alerts (plan 16, B-24, B-25, B-27). Bearer on every
 * route; somebody else's budget is `403`, an unknown one `USAGE_BUDGET_NOT_FOUND` (S-96).
 */
@Controller('usage')
@UseGuards(BearerAuthGuard)
export class UsageBudgetsController {
  constructor(
    @Inject(ManageBudgetsUseCase) private readonly budgets: ManageBudgetsUseCase,
    @Inject(BudgetStatusUseCases) private readonly status: BudgetStatusUseCases,
  ) {}

  @Get('budgets')
  async list(@CurrentUser() userId: UserId): Promise<UsageBudgetListPayload> {
    return { budgets: (await this.budgets.list(userId.value)).map(budgetPayload) };
  }

  @Get('budgets/status')
  async standing(@CurrentUser() userId: UserId): Promise<UsageBudgetStatusPayload> {
    const status = await this.status.status(userId.value);
    return {
      todayCostUsd: status.todayCost.toWire(),
      budgets: status.budgets.map((entry) => ({
        budgetId: entry.budget.id,
        periodStart: entry.periodStart.toISOString(),
        resetsAt: entry.resetsAt.toISOString(),
        spent: textOf(entry.spent, entry.budget.unit),
        percent: entry.percent,
        state: entry.state,
      })),
    };
  }

  @Post('budgets')
  @HttpCode(200)
  async create(
    @Body(new ZodPipe(createBudgetSchema)) body: CreateBudgetBody,
    @CurrentUser() userId: UserId,
  ): Promise<UsageBudgetViewPayload> {
    const draft: BudgetDraft = { ...body, limit: unitsOf(body.limit, body.unit) };
    return budgetPayload(await this.budgets.create(userId.value, draft));
  }

  @Patch('budgets/:budgetId')
  async update(
    @Param('budgetId') budgetId: string,
    @Body(new ZodPipe(updateBudgetSchema)) body: UpdateBudgetBody,
    @CurrentUser() userId: UserId,
  ): Promise<UsageBudgetViewPayload> {
    const { limit, ...rest } = body;
    const change =
      limit === undefined ? rest : { ...rest, limit: unitsOf(limit, body.unit ?? 'usd') };
    return budgetPayload(await this.budgets.update(userId.value, budgetId, change));
  }

  @Delete('budgets/:budgetId')
  async delete(
    @Param('budgetId') budgetId: string,
    @CurrentUser() userId: UserId,
  ): Promise<UsageBudgetViewPayload> {
    return budgetPayload(await this.budgets.delete(userId.value, budgetId));
  }

  @Get('alerts')
  async alerts(
    @Query(new ZodPipe(alertsQuerySchema)) query: AlertsQuery,
    @CurrentUser() userId: UserId,
  ): Promise<UsageBudgetAlertListPayload> {
    const since = query.since === undefined ? null : new Date(query.since);
    return { alerts: (await this.status.alerts(userId.value, since)).map(alertPayload) };
  }

  @Post('alerts/:alertId/seen')
  @HttpCode(200)
  async seen(
    @Param('alertId') alertId: string,
    @CurrentUser() userId: UserId,
  ): Promise<UsageBudgetAlertViewPayload> {
    const view = await this.status.seen(userId.value, alertId);
    if (view === null) {
      throw new UsageNotFoundError(alertId);
    }
    return alertPayload(view);
  }
}
