import {
  ClipboardCopy,
  Download,
  Gauge,
  Link,
  Radio,
  SlidersHorizontal,
  WrapText,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { FilterSelect } from '@/shared/components/FilterSelect';
import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/ui/button';
import type { LogsView } from '../hooks/useLogsView';
import type { TimeMode } from '../types/logs';

const MODE_KEYS: Readonly<Record<TimeMode, string>> = {
  local: 'diagnostics.logs.timeLocal',
  utc: 'diagnostics.logs.timeUtc',
  relative: 'diagnostics.logs.timeRelative',
};

/**
 * The actions of the list (plan 18, B-17, B-19, B-22): follow live, export the view, copy the lines
 * on screen as JSON lines, copy the link of the view, wrap the lines, how the time reads, the levels —
 * and, under `md`, the filters, which live in a sheet there. Every icon has its tooltip.
 */
export function LogsToolbar({
  view,
  desktop,
}: {
  readonly view: LogsView;
  readonly desktop: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-end gap-2">
      <Button
        variant={view.following ? 'primary' : 'outline'}
        aria-pressed={view.following}
        onClick={view.toggleFollow}
      >
        <Radio className="size-4" aria-hidden />
        {t('diagnostics.logs.follow')}
      </Button>
      <Button variant="outline" disabled={view.exporter.isExporting} onClick={view.exporter.run}>
        <Download className="size-4" aria-hidden />
        {t('diagnostics.logs.export')}
      </Button>
      <IconButton
        icon={ClipboardCopy}
        label={t('diagnostics.logs.copyVisible')}
        onClick={view.copyVisible}
      />
      <IconButton icon={Link} label={t('diagnostics.logs.copyLink')} onClick={view.copyLink} />
      <IconButton
        icon={WrapText}
        label={t('diagnostics.logs.wrap')}
        aria-pressed={view.wrap}
        onClick={() => {
          view.setWrap(!view.wrap);
        }}
      />
      <IconButton
        icon={Gauge}
        label={t('diagnostics.logs.levels')}
        aria-expanded={view.levelsOpen}
        onClick={() => {
          view.setLevelsOpen(!view.levelsOpen);
        }}
      />
      {!desktop && (
        <IconButton
          icon={SlidersHorizontal}
          label={t('diagnostics.logs.filters')}
          onClick={() => {
            view.setFiltersOpen(true);
          }}
        />
      )}
      <FilterSelect
        label={t('diagnostics.logs.time')}
        value={view.mode}
        options={(Object.keys(MODE_KEYS) as TimeMode[]).map((mode) => ({
          value: mode,
          label: t(MODE_KEYS[mode]),
        }))}
        onChange={(mode) => {
          view.setMode(mode as TimeMode);
        }}
      />
    </div>
  );
}
