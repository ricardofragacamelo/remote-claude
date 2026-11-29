import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { formatCount, formatDuration, formatInstant } from '../lib/usage-format';
import type { UsageAmounts, UsageTokens, UsageTurn } from '../types/usage';
import { UsageMoney } from './UsageMoney';

/** The canonical outcome of a turn (plan 27), in words — named in full, for the i18n check. */
const OUTCOME_KEYS: Readonly<Record<UsageTurn['outcome'], string>> = {
  completed: 'usage.outcome.completed',
  failed: 'usage.outcome.failed',
  limitReached: 'usage.outcome.limitReached',
  budgetExceeded: 'usage.outcome.budgetExceeded',
  cancelled: 'usage.outcome.cancelled',
};

/** How far the cost of a turn is to be trusted, in a sentence (S-78). */
const BASIS_KEYS: Readonly<Record<UsageTurn['costBasis'], string>> = {
  exact: 'usage.basis.exact',
  reset: 'usage.basis.reset',
  zeroed: 'usage.basis.zeroed',
  baselineUnknown: 'usage.basis.baselineUnknown',
};

/** What a model of a turn used, by kind, in one line. */
function tokensLine(tokens: UsageTokens, locale: string, t: TFunction): string {
  const count = (value: number | undefined): string => formatCount(value ?? 0, locale);

  return t('usage.detail.modelTokens', {
    input: count(tokens.inputTokens),
    output: count(tokens.outputTokens),
    cacheRead: count(tokens.cacheReadTokens),
    cacheWrite: count(tokens.cacheWriteTokens),
  });
}

/**
 * The turns of a detail (plan 16, B-19): when each ended, how long it took, how it ended, what each
 * model used by kind, what it cost — and the basis of that cost, said in a sentence (S-78). Numbers
 * only: nothing a turn said is kept.
 */
export function UsageTurnList({
  turns,
  amounts: { timeZone, rate, reported },
}: {
  readonly turns: readonly UsageTurn[];
  readonly amounts: UsageAmounts;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;

  return (
    <ol aria-label={t('usage.detail.turns')} className="flex flex-col divide-y divide-border">
      {turns.map((turn) => (
        <li key={turn.turnId} className="flex flex-col gap-1 py-2 text-ui-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-ui-strong">
              {formatInstant(turn.completedAt, locale, timeZone)}
            </span>
            <UsageMoney costUsd={turn.costUsd} rate={rate} reported={reported} />
          </div>
          <p className="text-muted-foreground">
            {t('usage.detail.turnFacts', {
              duration: formatDuration(turn.durationMs, locale),
              outcome: t(OUTCOME_KEYS[turn.outcome]),
            })}
          </p>
          <ul className="flex flex-col gap-0.5">
            {turn.models.map((model) => (
              <li key={model.model} className="flex flex-wrap gap-x-2">
                <span className="font-code">{model.model}</span>
                <span className="text-muted-foreground">{tokensLine(model.tokens, locale, t)}</span>
              </li>
            ))}
          </ul>
          <p className="text-ui-xs text-muted-foreground">{t(BASIS_KEYS[turn.costBasis])}</p>
        </li>
      ))}
    </ol>
  );
}
