import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsDesktop, useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { cn } from '@/shared/lib/utils';
import { CHART_FILLS, labelStep, stackOf } from '../lib/usage-chart';
import type { ChartModel } from '../lib/usage-chart';
import { barLabel, chartValue } from '../lib/usage-chart-text';
import { formatBucket } from '../lib/usage-format';
import type { UsageGranularity, UsageMetric } from '../lib/usage-search';

/** The motion a person asked the system to spare them (S-73). */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** The drawing's own units: a bar slot is ten wide, the plot a hundred tall. */
const SLOT = 10;
const GAP = 2;
const HEIGHT = 100;

export interface UsageChartPlotProps {
  readonly chart: ChartModel;
  readonly metric: UsageMetric;
  readonly granularity: UsageGranularity;

  /** The id of the sentence that describes the whole chart. */
  readonly summaryId: string;

  /** The bar whose details show — the one in focus, under the pointer, or tapped. */
  readonly active: number;
  onActive(index: number): void;
}

/** Where a key moves the focus among the bars, or `null` for a key that is not one of them. */
function nextIndex(key: string, current: number, count: number): number | null {
  const moves: Readonly<Record<string, number>> = {
    ArrowRight: Math.min(count - 1, current + 1),
    ArrowLeft: Math.max(0, current - 1),
    Home: 0,
    End: count - 1,
  };

  return moves[key] ?? null;
}

/**
 * The stacked bars (plan 16, B-16, D-26): an SVG of our own, coloured by the theme's tokens — no
 * literal colour, so changing the theme recolours it (S-71) —, each segment parted from its
 * neighbour by a line of the background (S-74). Over it, one button per bucket: focusable in order
 * by the arrows, its value and its composition announced (S-72), and its details shown on focus, on
 * hover and on a tap. The bars grow in, unless the system asks for less motion (S-73). The drawing
 * stretches to the width it is given — never a horizontal scroll —, and a phone gets fewer labels
 * on the axis.
 */
export function UsageChartPlot({
  chart,
  metric,
  granularity,
  summaryId,
  active,
  onActive,
}: UsageChartPlotProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const reduced = useMediaQuery(REDUCED_MOTION_QUERY, false);
  const narrow = !useIsDesktop();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [grown, setGrown] = useState(reduced);
  const width = Math.max(1, chart.bars.length) * SLOT;
  const step = labelStep(chart.bars.length, narrow);
  const context = { metric, granularity, locale: i18n.language, t };

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setGrown(true);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const next = nextIndex(event.key, index, chart.bars.length);

    if (next !== null) {
      event.preventDefault();
      onActive(next);
      buttons.current[next]?.focus();
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <p className="text-ui-xs text-muted-foreground" aria-hidden>
        {chartValue(chart.max, metric, i18n.language, t)}
      </p>
      <div
        role="group"
        aria-label={t('usage.chart.label')}
        aria-describedby={summaryId}
        className="relative h-48 w-full"
      >
        <svg
          aria-hidden
          data-motion={reduced ? 'none' : 'grow'}
          viewBox={`0 0 ${String(width)} ${String(HEIGHT)}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          <line
            x1={0}
            y1={HEIGHT}
            x2={width}
            y2={HEIGHT}
            className="stroke-border"
            vectorEffect="non-scaling-stroke"
          />
          <g
            style={{
              transform: grown || reduced ? 'scaleY(1)' : 'scaleY(0)',
              transformOrigin: 'bottom',
              transformBox: 'fill-box',
              transition: reduced ? 'none' : 'transform 400ms ease-out',
            }}
          >
            {chart.bars.map((bar, index) => (
              <Bar key={bar.start} bar={bar} position={index} max={chart.max} />
            ))}
          </g>
        </svg>
        <div className="absolute inset-0 flex">
          {chart.bars.map((bar, index) => {
            const activate = (): void => {
              onActive(index);
            };

            return (
              <button
                key={bar.start}
                ref={(element) => {
                  buttons.current[index] = element;
                }}
                type="button"
                tabIndex={index === active ? 0 : -1}
                aria-label={barLabel(bar, context)}
                aria-pressed={index === active}
                data-bucket={bar.start}
                className="h-full min-w-0 flex-1 rounded-sm hover:bg-accent/40 aria-pressed:bg-accent/30"
                onFocus={activate}
                onMouseEnter={activate}
                onClick={activate}
                onKeyDown={(event) => {
                  onKeyDown(event, index);
                }}
              />
            );
          })}
        </div>
      </div>
      <div className="flex text-ui-xs text-muted-foreground" aria-hidden>
        {chart.bars.map((bar, index) => (
          <span key={bar.start} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
            {index % step === 0 ? formatBucket(bar.start, granularity, i18n.language) : null}
          </span>
        ))}
      </div>
    </div>
  );
}

/** One bar's segments, stacked bottom to top in the order of the legend. */
function Bar({
  bar,
  position,
  max,
}: {
  readonly bar: ChartModel['bars'][number];
  readonly position: number;
  readonly max: number;
}): React.JSX.Element {
  const drawn = stackOf(bar, max, HEIGHT);

  return (
    <g>
      {drawn.map(({ segment, height, top: y }) => (
        <rect
          key={segment.model ?? ''}
          data-model={segment.model ?? ''}
          x={position * SLOT + GAP / 2}
          y={y}
          width={SLOT - GAP}
          height={height}
          className={cn(CHART_FILLS[segment.colour], 'stroke-background')}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}
