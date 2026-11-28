import { ClipboardCopy, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/components/ErrorState';
import { Panel } from '@/shared/components/Panel';
import { Button } from '@/shared/components/ui/button';
import { useDiagnosticReport } from '../hooks/useDiagnosticReport';
import type { DiagnosticReportSource } from '../hooks/useDiagnosticReport';

/** What a copy came to, said — nothing before one was tried. */
const COPY_STATES = {
  idle: null,
  copied: 'diagnostics.report.copied',
  failed: 'diagnostics.report.copyFailed',
} as const;

/**
 * The diagnostic report (plan 18, B-30, S-115): "copy" (markdown) and "download" (JSON) — what goes
 * with a request for help instead of a screenshot, redacted, with the backend's lines for an operator
 * alone.
 */
export function DiagnosticReportPanel(source: DiagnosticReportSource): React.JSX.Element {
  const { t } = useTranslation();
  const report = useDiagnosticReport(source);
  const said = COPY_STATES[report.copyState];
  const disabled = source.report === undefined || report.busy;

  return (
    <Panel title={t('diagnostics.report.title')} description={t('diagnostics.report.purpose')}>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="touch" disabled={disabled} onClick={report.copy}>
          <ClipboardCopy className="size-4" aria-hidden />
          {t('diagnostics.report.copy')}
        </Button>
        <Button variant="outline" size="touch" disabled={disabled} onClick={report.download}>
          <Download className="size-4" aria-hidden />
          {t('diagnostics.report.download')}
        </Button>
        {said !== null && (
          <span role="status" className="text-ui-sm text-muted-foreground">
            {t(said)}
          </span>
        )}
      </div>
      {source.capabilities?.operator !== true && (
        <p className="text-ui-sm text-muted-foreground">{t('diagnostics.report.noLines')}</p>
      )}
      {report.error !== null && <ErrorState error={report.error} />}
    </Panel>
  );
}
