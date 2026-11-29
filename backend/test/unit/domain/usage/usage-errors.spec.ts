import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  UsageBudgetConflictError,
  UsageBudgetExceededError,
  UsageBudgetNotFoundError,
  UsageExportTooLargeError,
  UsageRangeTooLongError,
} from '@domain/usage';
import { DomainError } from '@domain/shared';
import { httpStatusFor, retryAfterFor, toErrorEnvelope } from '@shared/errors/error-catalogue';

const REPO = path.join(import.meta.dirname, '../../../../..');

/** The rows of the catalogue of doc 04 — the source of truth, written before the code (B-03). */
function documentedStatuses(): Map<string, number> {
  const doc = readFileSync(
    path.join(REPO, 'docs/architecture/shared/04-errors-and-http.md'),
    'utf8',
  );
  return new Map(
    [...doc.matchAll(/^\| `([A-Z_]+)` \| (\d{3}) \|/gm)].map((row) => [
      row[1] ?? '',
      Number(row[2]),
    ]),
  );
}

/** A key of a nested JSON catalogue, or `undefined`. */
function keyIn(file: string, key: string): unknown {
  const catalogue = JSON.parse(readFileSync(path.join(REPO, file), 'utf8')) as unknown;
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node !== null && typeof node === 'object'
          ? (node as Record<string, unknown>)[part]
          : undefined,
      catalogue,
    );
}

const RESETS_AT = new Date('2026-11-30T03:00:00.000Z');

const EXCEEDED = new UsageBudgetExceededError({
  budgetId: 'b1',
  scope: 'folder',
  folder: '/home/a/project',
  period: 'day',
  unit: 'usd',
  limit: '10.00',
  spent: '10.42',
  resetsAt: RESETS_AT,
  retryAfterSeconds: 3600,
});

describe('the refusals of usage — plan 16, B-03', () => {
  it.each([
    [
      new UsageRangeTooLongError(731),
      'USAGE_RANGE_TOO_LONG',
      422,
      'usage.error.rangeTooLong',
      { maxDays: 731 },
    ],
    [
      new UsageExportTooLargeError(100_000, 120_000),
      'USAGE_EXPORT_TOO_LARGE',
      422,
      'usage.error.exportTooLarge',
      { limit: 100_000 },
    ],
    [
      new UsageBudgetNotFoundError('b9'),
      'USAGE_BUDGET_NOT_FOUND',
      404,
      'usage.error.budgetNotFound',
      { budgetId: 'b9' },
    ],
    [
      new UsageBudgetConflictError('b2'),
      'USAGE_BUDGET_CONFLICT',
      409,
      'usage.error.budgetConflict',
      { budgetId: 'b2' },
    ],
    [
      EXCEEDED,
      'USAGE_BUDGET_EXCEEDED',
      429,
      'usage.error.budgetExceeded',
      {
        budgetId: 'b1',
        scope: 'folder',
        folder: '/home/a/project',
        period: 'day',
        unit: 'usd',
        limit: '10.00',
        spent: '10.42',
        resetsAt: RESETS_AT.toISOString(),
        retryAfterSeconds: 3600,
      },
    ],
  ])('%s is %s, %i, with its key and parameters', (error, code, status, messageKey, params) => {
    expect(error).toBeInstanceOf(DomainError);
    expect(error.code).toBe(code);
    expect(httpStatusFor(error.code)).toBe(status);
    expect(error.messageKey).toBe(messageKey);
    expect(error.params).toEqual(params);
    expect(error.name).toBe(error.constructor.name);
    expect(toErrorEnvelope(error, 't').error.httpEquivalent).toBe(status);
  });

  it('leaves the folder out of a refusal by a budget of the user', () => {
    const own = new UsageBudgetExceededError({ ...EXCEEDED.facts, scope: 'user', folder: null });
    expect(own.params).not.toHaveProperty('folder');
  });

  it('says how long to wait in the Retry-After of a refusal by a budget', () => {
    const envelope = toErrorEnvelope(EXCEEDED, 't');
    expect(retryAfterFor(envelope.error.httpEquivalent, envelope)).toBe(3600);
  });

  it('keeps the rows it adds in the catalogue of doc 04, with the same statuses — S-04', () => {
    const documented = documentedStatuses();
    for (const code of [
      'USAGE_RANGE_TOO_LONG',
      'USAGE_EXPORT_TOO_LARGE',
      'USAGE_BUDGET_NOT_FOUND',
      'USAGE_BUDGET_CONFLICT',
      'USAGE_BUDGET_EXCEEDED',
    ]) {
      expect(documented.get(code), code).toBe(httpStatusFor(code));
    }
  });

  it('has every key translated in en and pt-BR of the web, and the refusal by budget in the app — S-04', () => {
    for (const key of [
      'usage.error.rangeTooLong',
      'usage.error.exportTooLarge',
      'usage.error.budgetNotFound',
      'usage.error.budgetConflict',
      'usage.error.budgetExceeded',
    ]) {
      expect(keyIn('web/src/shared/i18n/locales/en.json', key), key).toEqual(expect.any(String));
      expect(keyIn('web/src/shared/i18n/locales/pt-BR.json', key), key).toEqual(expect.any(String));
    }

    for (const file of ['mobile/lib/l10n/app_en.arb', 'mobile/lib/l10n/app_pt.arb']) {
      expect(keyIn(file, 'usageErrorBudgetExceeded'), file).toEqual(expect.any(String));
    }
  });
});
