import { useTranslation } from 'react-i18next';

import { formatCount, moneyText, runningSums } from '../lib/usage-format';
import type { UsageTurn } from '../types/usage';

/** The drawing's own units. */
const WIDTH = 100;
const HEIGHT = 24;

/**
 * The small chart of a detail (plan 16, B-19): the cost — or the tokens — as it grew turn by turn,
 * oldest first, with its last value said in words for whoever does not see the line.
 */
export function UsageSparkline({
  turns,
  byCost,
}: {
  readonly turns: readonly UsageTurn[];
  readonly byCost: boolean;
}): React.JSX.Element | null {
  const { t, i18n } = useTranslation();

  if (turns.length < 2) {
    return null;
  }

  const { sums, total } = runningSums(turns, byCost);
  const top = Math.max(1e-9, total);
  const points = sums
    .map((sum, index) => {
      const x = (index / (sums.length - 1)) * WIDTH;
      const y = HEIGHT - (sum / top) * HEIGHT;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
  const said = byCost
    ? moneyText(total.toFixed(6), i18n.language, t)
    : formatCount(total, i18n.language);

  return (
    <svg
      role="img"
      aria-label={t('usage.detail.sparkline', { total: said, turns: turns.length })}
      viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
      preserveAspectRatio="none"
      className="h-10 w-full"
    >
      <polyline
        points={points}
        fill="none"
        className="stroke-chart-1"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
