import { z } from 'zod';

/** The most a dollar budget may be — what keeps a typo of three zeros out (plan 16, B-24, S-93). */
export const MAX_BUDGET_USD = 100_000;

/** The most a token budget may be. */
export const MAX_BUDGET_TOKENS = 1_000_000_000_000;

const thresholds = z
  .array(z.number().int().min(1).max(100))
  .min(1)
  .max(10)
  .refine((list) => new Set(list).size === list.length, { message: 'repeated threshold' });

/** A limit as the person types it: dollars with up to two places, or a whole count of tokens. */
const limit = z.string().regex(/^\d{1,13}(\.\d{1,2})?$/);

/** The body of `POST /usage/budgets` (S-93, S-94). Every problem goes back in one `details[]`. */
export const createBudgetSchema = z
  .strictObject({
    scope: z.enum(['user', 'folder']),
    folder: z.string().min(1).max(4_096).nullable().default(null),
    period: z.enum(['day', 'month']),
    unit: z.enum(['usd', 'tokens']).default('usd'),
    limit,
    thresholds: thresholds.default([50, 80, 100]),
    mode: z.enum(['notify', 'block']).default('notify'),
    push: z.boolean().default(false),
  })
  .superRefine((body, context) => {
    if ((body.scope === 'folder') !== (body.folder !== null)) {
      context.addIssue({
        code: 'custom',
        path: ['folder'],
        message: 'a folder budget names its folder',
      });
    }
    refineLimit(body.unit, body.limit, context);
  });

export type CreateBudgetBody = z.infer<typeof createBudgetSchema>;

/** The body of `PATCH /usage/budgets/:budgetId` — what may change, every field optional. */
export const updateBudgetSchema = z
  .strictObject({
    unit: z.enum(['usd', 'tokens']).optional(),
    limit: limit.optional(),
    thresholds: thresholds.optional(),
    mode: z.enum(['notify', 'block']).optional(),
    push: z.boolean().optional(),
  })
  .superRefine((body, context) => {
    // Together or not at all: a limit is a number of a unit, and either alone would rescale the
    // other — 5000 meant as tokens read as dollars, or ten dollars read as ten billion tokens.
    if (body.unit !== undefined && body.limit === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['limit'],
        message: 'a unit changes with its limit',
      });
    }
    if (body.limit !== undefined && body.unit === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['unit'],
        message: 'a limit is sent with its unit',
      });
    }
    if (body.limit !== undefined) {
      refineLimit(body.unit ?? 'usd', body.limit, context);
    }
  });

export type UpdateBudgetBody = z.infer<typeof updateBudgetSchema>;

/** `?since` of the alerts: an instant. */
export const alertsQuerySchema = z.object({
  since: z
    .string()
    .refine((text) => !Number.isNaN(Date.parse(text)), { message: 'not an instant' })
    .optional(),
});

export type AlertsQuery = z.infer<typeof alertsQuerySchema>;

/** A limit above zero, within the ceiling of its unit, and whole for tokens (S-93). */
function refineLimit(unit: 'usd' | 'tokens', text: string, context: z.RefinementCtx): void {
  const value = Number(text);
  const ceiling = unit === 'usd' ? MAX_BUDGET_USD : MAX_BUDGET_TOKENS;
  if (value <= 0 || value > ceiling || (unit === 'tokens' && text.includes('.'))) {
    context.addIssue({
      code: 'custom',
      path: ['limit'],
      message: 'outside the limits of a budget',
    });
  }
}
