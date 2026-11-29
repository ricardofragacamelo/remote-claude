import type { AppErrorDetail } from '@/shared/api/errors';
import { dollarsOf, tokenCount } from './usage-format';
import type {
  BudgetChange,
  BudgetDraft,
  BudgetMode,
  BudgetPeriod,
  BudgetScope,
  BudgetUnit,
  UsageBudget,
} from '../types/budget';
import type { UsageTotals } from '../types/usage';

/** The most a dollar budget may be — the backend's own ceiling (S-93). */
export const MAX_BUDGET_USD = 100_000;

/** The most a token budget may be. */
export const MAX_BUDGET_TOKENS = 1_000_000_000_000;

/** How many thresholds a budget may have. */
export const MAX_THRESHOLDS = 10;

/** The thresholds a new budget starts with (B-23). */
export const DEFAULT_THRESHOLDS: readonly number[] = [50, 80, 100];

const USD_LIMIT = /^\d{1,13}(\.\d{1,2})?$/;
const TOKEN_LIMIT = /^\d{1,13}$/;

/** The form as typed: every field a string or a choice, any of them still wrong. */
export interface BudgetForm {
  readonly scope: BudgetScope;
  readonly folder: string | undefined;
  readonly period: BudgetPeriod;
  readonly unit: BudgetUnit;
  readonly limit: string;
  readonly thresholds: string;
  readonly mode: BudgetMode;
  readonly push: boolean;
}

/** What is wrong with each field — a translation key, named in full here. */
export interface BudgetProblems {
  readonly folder?: string;
  readonly limit?: string;
  readonly thresholds?: string;
}

/** The form a new budget opens with, or the one of the budget being edited. */
export function formOf(budget: UsageBudget | null, unit: BudgetUnit): BudgetForm {
  if (budget === null) {
    return {
      scope: 'user',
      folder: undefined,
      period: 'day',
      unit,
      limit: '',
      thresholds: DEFAULT_THRESHOLDS.join(', '),
      mode: 'notify',
      push: false,
    };
  }

  return {
    scope: budget.scope,
    folder: budget.folder ?? undefined,
    period: budget.period,
    unit: budget.unit,
    limit: budget.limit,
    thresholds: budget.thresholds.join(', '),
    mode: budget.mode,
    push: budget.push,
  };
}

/** The limit as the backend takes it — a comma read as the decimal point — or `null` when wrong. */
export function limitOf(text: string, unit: BudgetUnit): string | null {
  const limit = text.trim().replace(',', '.');
  const shape = unit === 'usd' ? USD_LIMIT : TOKEN_LIMIT;
  const ceiling = unit === 'usd' ? MAX_BUDGET_USD : MAX_BUDGET_TOKENS;
  const value = Number(limit);

  return shape.test(limit) && value > 0 && value <= ceiling ? limit : null;
}

/** The thresholds as typed — "50, 80, 100" — ascending, or `null` when any is wrong. */
export function thresholdsOf(text: string): readonly number[] | null {
  const parts = text.split(/[\s,;]+/).filter((part) => part !== '');
  const values = parts.map(Number);
  const valid =
    values.length > 0 &&
    values.length <= MAX_THRESHOLDS &&
    parts.every((part) => /^\d{1,3}$/.test(part)) &&
    values.every((value) => value >= 1 && value <= 100) &&
    new Set(values).size === values.length;

  return valid ? [...values].sort((left, right) => left - right) : null;
}

/** Every problem of the form at once, inline beside its field (S-93) — and the draft, once none. */
export function checkForm(form: BudgetForm): {
  readonly draft: BudgetDraft | null;
  readonly problems: BudgetProblems;
} {
  const limit = limitOf(form.limit, form.unit);
  const thresholds = thresholdsOf(form.thresholds);
  const folder = form.scope === 'folder' ? (form.folder ?? null) : null;
  const problems: BudgetProblems = {
    ...(form.scope === 'folder' && folder === null
      ? { folder: 'usage.budgetForm.folderRequired' }
      : {}),
    ...(limit === null ? { limit: limitProblem(form.unit) } : {}),
    ...(thresholds === null ? { thresholds: 'usage.budgetForm.thresholdsInvalid' } : {}),
  };

  if (limit === null || thresholds === null || problems.folder !== undefined) {
    return { draft: null, problems };
  }

  return {
    draft: {
      scope: form.scope,
      folder,
      period: form.period,
      unit: form.unit,
      limit,
      thresholds,
      mode: form.mode,
      push: form.push,
    },
    problems,
  };
}

function limitProblem(unit: BudgetUnit): string {
  return unit === 'usd'
    ? 'usage.budgetForm.limitInvalidUsd'
    : 'usage.budgetForm.limitInvalidTokens';
}

/**
 * What editing changes of `budget` — only the fields that differ, so the trail says what moved. The
 * limit and its unit always go together: a limit means nothing without its unit, and the backend
 * takes neither alone.
 */
export function changeOf(draft: BudgetDraft, budget: UsageBudget): BudgetChange {
  const sameThresholds = draft.thresholds.join(',') === budget.thresholds.join(',');
  const sameLimit = draft.unit === budget.unit && Number(draft.limit) === Number(budget.limit);

  return {
    ...(sameLimit ? {} : { unit: draft.unit, limit: draft.limit }),
    ...(sameThresholds ? {} : { thresholds: draft.thresholds }),
    ...(draft.mode === budget.mode ? {} : { mode: draft.mode }),
    ...(draft.push === budget.push ? {} : { push: draft.push }),
  };
}

/** What the backend said is wrong with each field (`details[]`), in the words of the form. */
export function serverProblems(details: readonly AppErrorDetail[]): BudgetProblems {
  const fields = new Set(details.map((detail) => detail.field.split('.')[0]));

  return {
    ...(fields.has('folder') ? { folder: 'usage.budgetForm.folderRequired' } : {}),
    ...(fields.has('limit') ? { limit: 'usage.budgetForm.limitRefused' } : {}),
    ...(fields.has('thresholds') ? { thresholds: 'usage.budgetForm.thresholdsInvalid' } : {}),
  };
}

/**
 * What a budget of `limit` would already be at, with what was spent so far in its period (S-114) —
 * rounded down, as the standings are — or `null` while either is unknown.
 */
export function previewPercent(spent: number | null, limit: string | null): number | null {
  if (spent === null || limit === null) {
    return null;
  }

  return Math.floor((spent / Number(limit)) * 100);
}

/** What a period's totals spent, in a budget's unit — no cost reported counts as nothing spent. */
export function spentOf(totals: UsageTotals, unit: BudgetUnit): number {
  return unit === 'usd' ? (dollarsOf(totals.costUsd) ?? 0) : tokenCount(totals.tokens);
}
