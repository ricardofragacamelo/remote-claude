import { useTranslation } from 'react-i18next';

import type { AuditSummaryPayload } from '@remote-claude/contracts';

import { cn } from '@/shared/lib/utils';
import type { AuditSearch } from '../lib/audit-search';

/** One card of the summary: what it counts, and the filter a click applies (B-18, S-79). */
interface SummaryCard {
  readonly key: string;
  readonly count: (summary: AuditSummaryPayload) => number;
  readonly filter: Partial<AuditSearch> | null;
}

const CARDS: readonly SummaryCard[] = [
  { key: 'audit.summary.total', count: (s) => s.total, filter: null },
  {
    key: 'audit.summary.notAsked',
    count: (s) => s.byDecision.notAsked,
    filter: { decision: ['notAsked'] },
  },
  {
    key: 'audit.summary.asked',
    count: (s) => s.byDecision.allowed + s.byDecision.denied,
    filter: { decision: ['allowed', 'denied'] },
  },
  {
    key: 'audit.summary.denied',
    count: (s) => s.byDecision.denied,
    filter: { decision: ['denied'] },
  },
  {
    key: 'audit.summary.failed',
    count: (s) => s.byOutcome.failed,
    filter: { outcome: ['failed'] },
  },
  {
    key: 'audit.summary.interrupted',
    count: (s) => s.byOutcome.interrupted,
    filter: { outcome: ['interrupted'] },
  },
  { key: 'audit.summary.running', count: (s) => s.running, filter: { outcome: ['none'] } },
];

/** What a click on a card does: apply its filter — nothing, for the card that only counts. */
function filterOf(
  card: SummaryCard,
  onFilter: (filter: Partial<AuditSearch>) => void,
): (() => void) | undefined {
  const filter = card.filter;
  return filter === null ? undefined : () => onFilter(filter);
}

export interface AuditSummaryCardsProps {
  readonly summary: AuditSummaryPayload | null;
  readonly isLoading: boolean;
  onFilter(filter: Partial<AuditSearch>): void;
}

/**
 * The period in numbers (plan 14, B-18): each card is a filter — a click applies it, and the filter
 * shows as a chip that removes it (S-79). The numbers are of the same invocations the list brings with
 * the same filter (S-49). While they load, the cards keep their place (S-86).
 */
export function AuditSummaryCards({
  summary,
  isLoading,
  onFilter,
}: AuditSummaryCardsProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language);

  return (
    <ul
      className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7"
      aria-label={t('audit.summary.label')}
      aria-busy={isLoading}
    >
      {CARDS.map((card) => (
        <li key={card.key}>
          <button
            type="button"
            disabled={card.filter === null}
            onClick={filterOf(card, onFilter)}
            className={cn(
              'flex w-full flex-col rounded border border-border p-2 text-left',
              card.filter !== null && 'hover:bg-accent',
            )}
          >
            <span className="font-ui text-ui-xs text-muted-foreground">{t(card.key)}</span>
            <span className="text-ui-lg tabular-nums">
              {summary === null ? (
                <span className="inline-block h-5 w-8 animate-pulse rounded bg-muted" />
              ) : (
                number.format(card.count(summary))
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
