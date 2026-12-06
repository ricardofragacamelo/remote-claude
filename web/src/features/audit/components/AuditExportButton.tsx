import { useState } from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useCommands } from '@/features/commands';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { useAuditExport } from '../hooks/useAuditExport';
import type { AuditExport, AuditExportFormat } from '../hooks/useAuditExport';
import { useAuditSummary } from '../hooks/useAuditSummary';
import { filterQuery } from '../lib/audit-query';
import type { AuditSearch } from '../lib/audit-search';

/** How many invocations one file carries, at most (ADR-026) — the server's own ceiling, said first. */
export const AUDIT_EXPORT_LIMIT = 10_000;

const FORMATS: readonly { readonly format: AuditExportFormat; readonly key: string }[] = [
  { format: 'csv', key: 'audit.export.csv' },
  { format: 'jsonl', key: 'audit.export.jsonl' },
];

/**
 * "Export" in the header of the trail (plan 14, B-32): the filter of the list as a file, with how
 * many invocations it will have and in what format before anything is sent — and, past the ceiling,
 * the way to narrow it rather than a dry error (S-135).
 */
export function AuditExportButton({ search }: { readonly search: AuditSearch }): React.JSX.Element {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // In the palette too, with the commands of the screen (B-34).
  useCommands([
    {
      id: 'audit.export',
      labelKey: 'audit.command.export',
      category: 'view',
      icon: Download,
      run: () => setOpen(true),
    },
  ]);

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Download aria-hidden className="size-3.5" />
        {t('audit.export.open')}
      </Button>
      {open && <ExportDialog search={search} onClose={() => setOpen(false)} />}
    </>
  );
}

function ExportDialog({
  search,
  onClose,
}: {
  readonly search: AuditSearch;
  onClose(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [now] = useState(() => new Date());
  const [format, setFormat] = useState<AuditExportFormat>('csv');
  const summary = useAuditSummary(search, now);
  const exporter = useAuditExport();
  const count = summary.data?.total ?? null;
  const tooMany = count !== null && count > AUDIT_EXPORT_LIMIT;

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('audit.export.title')}</DialogTitle>
          <DialogDescription>{t('audit.export.description')}</DialogDescription>
        </DialogHeader>
        <fieldset className="flex flex-col gap-1">
          <legend className="text-ui-sm">{t('audit.export.format')}</legend>
          {FORMATS.map((option) => (
            <label key={option.format} className="flex items-center gap-2 text-ui-sm">
              <input
                type="radio"
                name="audit-export-format"
                checked={format === option.format}
                onChange={() => setFormat(option.format)}
              />
              {t(option.key)}
            </label>
          ))}
        </fieldset>
        <CountLine count={count} tooMany={tooMany} />
        <ExportResult exporter={exporter} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('audit.export.close')}
          </Button>
          <Button
            disabled={count === null || tooMany || exporter.exporting}
            onClick={() => exporter.run(filterQuery(search, now), format)}
          >
            {t(exporter.exporting ? 'audit.export.exporting' : 'audit.export.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** How many invocations the file will have — or, past the ceiling, the way to narrow it (S-135). */
type CountLineProps = Readonly<{ count: number | null; tooMany: boolean }>;

function CountLine({ count, tooMany }: CountLineProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <p role="status" className="text-ui-sm">
      {count === null
        ? t('audit.export.counting')
        : t(tooMany ? 'audit.export.tooMany' : 'audit.export.count', {
            count,
            limit: AUDIT_EXPORT_LIMIT,
          })}
    </p>
  );
}

/** What came of the last export: the file saved, or why it was refused. */
function ExportResult({ exporter }: { readonly exporter: AuditExport }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      {exporter.error !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(exporter.error.messageKey, exporter.error.params)}
        </p>
      )}
      {exporter.saved !== null && (
        <p className="text-ui-sm">{t('audit.export.saved', { name: exporter.saved })}</p>
      )}
    </>
  );
}
