import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { CHART_SWATCHES } from '../lib/usage-chart';
import type { ChartBar, ChartModel, ChartSeries } from '../lib/usage-chart';
import { chartValue, seriesName } from '../lib/usage-chart-text';
import { formatBucket } from '../lib/usage-format';
import type { UsageGranularity, UsageMetric } from '../lib/usage-search';

/** The colour of a series, as a square beside its name — never the only way to tell them apart. */
function Swatch({ colour }: { readonly colour: number }): React.JSX.Element {
  return (
    <span
      aria-hidden
      className={cn('inline-block size-3 shrink-0 rounded-sm', CHART_SWATCHES[colour])}
    />
  );
}

export interface UsageLegendProps {
  readonly legend: readonly ChartSeries[];

  /** The models the screen is filtered by — the isolated one is pressed. */
  readonly isolated: readonly string[] | undefined;
  onIsolate(model: string | null): void;
}

/**
 * The legend (B-16): always on screen, in the order of the stack, with the name of each model —
 * colour is never the only clue. Pressing a model isolates it; pressing it again shows them all.
 * "Others" is a group, not a model, and cannot be isolated.
 */
export function UsageLegend({ legend, isolated, onIsolate }: UsageLegendProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <ul aria-label={t('usage.chart.legend')} className="flex flex-wrap gap-x-4 gap-y-1 text-ui-sm">
      {legend.map((entry) =>
        entry.model === null ? (
          <li key="others" className="flex min-h-touch items-center gap-2 md:min-h-0">
            <Swatch colour={entry.colour} />
            {t('usage.chart.others')}
          </li>
        ) : (
          <li key={entry.model}>
            <LegendButton
              entry={entry}
              model={entry.model}
              pressed={isolated?.length === 1 && isolated[0] === entry.model}
              onIsolate={onIsolate}
            />
          </li>
        ),
      )}
    </ul>
  );
}

function LegendButton({
  entry,
  model,
  pressed,
  onIsolate,
}: {
  readonly entry: ChartSeries;
  readonly model: string;
  readonly pressed: boolean;
  onIsolate(model: string | null): void;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      aria-pressed={pressed}
      title={t(pressed ? 'usage.chart.showAll' : 'usage.chart.isolate', { model })}
      className="flex min-h-touch items-center gap-2 rounded-md px-1 hover:bg-accent aria-pressed:bg-accent md:min-h-0"
      onClick={() => {
        onIsolate(pressed ? null : model);
      }}
    >
      <Swatch colour={entry.colour} />
      {model}
    </button>
  );
}

export interface UsageChartDetailsProps {
  readonly bar: ChartBar;
  readonly metric: UsageMetric;
  readonly granularity: UsageGranularity;
  onPick(start: string): void;
}

/**
 * The tooltip of the chart, kept under it rather than floating over it — a tap shows it as a focus
 * or a hover does, and a phone has room for it: the bucket, its total, each model with its value,
 * and the way to filter the screen to that bucket.
 */
export function UsageChartDetails({
  bar,
  metric,
  granularity,
  onPick,
}: UsageChartDetailsProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const day = formatBucket(bar.start, granularity, i18n.language);

  return (
    <div
      data-testid="usage-chart-details"
      className="flex flex-col gap-2 rounded-lg border border-border p-3 text-ui-sm"
    >
      <p className="font-ui-strong">
        {t('usage.chart.detailsTotal', {
          day,
          total: chartValue(bar.total, metric, i18n.language, t),
        })}
      </p>
      <ul className="flex flex-col gap-1">
        {bar.segments
          .filter((segment) => segment.value > 0)
          .map((segment) => (
            <li key={segment.model ?? 'others'} className="flex items-center gap-2">
              <Swatch colour={segment.colour} />
              <span className="min-w-0 flex-1 truncate">{seriesName(segment.model, t)}</span>
              <span>{chartValue(segment.value, metric, i18n.language, t)}</span>
            </li>
          ))}
      </ul>
      <Button
        variant="outline"
        size="touch"
        className="self-start md:h-8"
        onClick={() => {
          onPick(bar.start);
        }}
      >
        {t('usage.chart.pick', { day })}
      </Button>
    </div>
  );
}

export interface UsageChartTableProps {
  readonly chart: ChartModel;
  readonly metric: UsageMetric;
  readonly granularity: UsageGranularity;
}

/** "View as table" (S-72): the same numbers as the chart, in a semantic table. */
export function UsageChartTable({
  chart,
  metric,
  granularity,
}: UsageChartTableProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const value = (amount: number): string => chartValue(amount, metric, i18n.language, t);

  return (
    <div
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a long period scrolls inside this box, and a region that scrolls must be reachable by keyboard (WCAG 2.1.1, axe scrollable-region-focusable; plan 16, S-122)
      tabIndex={0}
      className="max-h-96 overflow-auto focus-visible:outline-2 focus-visible:outline-ring"
    >
      <table className="w-full text-ui-sm">
        <caption className="sr-only">{t('usage.chart.tableCaption')}</caption>
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th scope="col" className="p-2">
              {t('usage.chart.tableBucket')}
            </th>
            {chart.legend.map((entry) => (
              <th key={entry.model ?? 'others'} scope="col" className="p-2 text-right">
                {seriesName(entry.model, t)}
              </th>
            ))}
            <th scope="col" className="p-2 text-right">
              {t('usage.chart.tableTotal')}
            </th>
          </tr>
        </thead>
        <tbody>
          {chart.bars.map((bar) => (
            <tr key={bar.start} className="border-b border-border">
              <th scope="row" className="p-2 text-left font-normal">
                {formatBucket(bar.start, granularity, i18n.language)}
              </th>
              {bar.segments.map((segment) => (
                <td key={segment.model ?? 'others'} className="p-2 text-right">
                  {value(segment.value)}
                </td>
              ))}
              <td className="p-2 text-right font-ui-strong">{value(bar.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
