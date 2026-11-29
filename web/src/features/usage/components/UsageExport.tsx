import { Download, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { LearnMore } from '@/shared/components/LearnMore';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import type { UsageExport } from '../hooks/useUsageExport';
import { USAGE_HELP } from '../lib/usage-help';

/**
 * "Export" in the heading of the screen (plan 16, B-20): by turn or by day, with the filters on
 * screen. While a file is on its way the button says so, and nothing else on the screen waits.
 */
export function UsageExportMenu({
  exporter,
}: {
  readonly exporter: UsageExport;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="md:h-8"
          disabled={!exporter.available || exporter.exporting !== null}
        >
          <Download className="size-4" aria-hidden />
          {exporter.exporting === null ? t('usage.export.action') : t('usage.export.running')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onSelect={() => {
            exporter.run('turn');
          }}
        >
          {t('usage.export.byTurn')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            exporter.run('day');
          }}
        >
          {t('usage.export.byDay')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * What became of the last export: the file saved, or the refusal translated — and, for one too
 * large, the way out: exporting by day, far smaller (S-79).
 */
export function UsageExportStatus({
  exporter,
}: {
  readonly exporter: UsageExport;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const { error, saved } = exporter;

  if (error === null && saved === null) {
    return null;
  }

  return (
    <div
      role={error === null ? 'status' : 'alert'}
      className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-ui-sm"
    >
      <span className={error === null ? undefined : 'text-destructive'}>
        {error === null
          ? t('usage.export.saved', { name: saved })
          : t(error.messageKey, error.params)}
      </span>
      {error?.code === 'USAGE_EXPORT_TOO_LARGE' && (
        <Button
          variant="outline"
          className="md:h-8"
          onClick={() => {
            exporter.run('day');
          }}
        >
          {t('usage.export.byDay')}
        </Button>
      )}
      {error !== null && <LearnMore section={USAGE_HELP.export} topic={t('usage.topic.export')} />}
      <IconButton icon={X} label={t('usage.export.dismiss')} onClick={exporter.dismiss} />
    </div>
  );
}
