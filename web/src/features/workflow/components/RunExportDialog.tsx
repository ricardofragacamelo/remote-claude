import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { useRunExport } from '../hooks/useRunExchange';
import { RUN_EXPORT_FORMATS } from '../types/workflow';
import type { RunExportFormat } from '../types/workflow';
import { ErrorLine } from './ErrorLine';

export interface RunExportDialogProps {
  readonly runId: string;
  /** The run has not ended: what leaves is the instant it is in (S-114). */
  readonly inCourse: boolean;
  /** The form chosen when it opens — the package, from the notice of retention. */
  readonly initial?: RunExportFormat;
  onClose(): void;
}

/** What each form is, in words — and what it carries. */
const FORMAT_KEYS: Readonly<Record<RunExportFormat, { label: string; about: string }>> = {
  yaml: {
    label: 'workflow.runExchange.formatYaml',
    about: 'workflow.runExchange.formatYamlAbout',
  },
  bundle: {
    label: 'workflow.runExchange.formatBundle',
    about: 'workflow.runExchange.formatBundleAbout',
  },
  md: { label: 'workflow.runExchange.formatMd', about: 'workflow.runExchange.formatMdAbout' },
};

/**
 * Exporting a run (plan 33, B-20): the text, the package or the report (S-113), with what leaves
 * said before a byte does — prompts, summaries, the logs of commands, which may have printed a
 * secret, the names of who decided (proposal §15.5); for a run in course, that the instant leaves
 * (S-114). The export is in the trail before its first byte; a refusal says why.
 */
export function RunExportDialog({
  runId,
  inCourse,
  initial = 'bundle',
  onClose,
}: RunExportDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const [format, setFormat] = useState<RunExportFormat>(initial);
  const exporting = useRunExport();

  return (
    <DialogFrame
      open
      onClose={onClose}
      title={t('workflow.runExchange.exportTitle')}
      description={t('workflow.runExchange.exportDescription')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('workflow.runExchange.close')}
          </Button>
          <Button disabled={exporting.exporting} onClick={() => exporting.run(runId, format)}>
            {t('workflow.runExchange.export')}
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-2 text-ui-sm">
        <legend className="font-medium">{t('workflow.runExchange.formatLegend')}</legend>
        {RUN_EXPORT_FORMATS.map((value) => (
          <div key={value} className="flex items-start gap-2">
            <input
              id={`run-export-${value}`}
              type="radio"
              name="run-export-format"
              value={value}
              checked={format === value}
              onChange={() => setFormat(value)}
            />
            <label htmlFor={`run-export-${value}`}>
              <span className="font-medium">{t(FORMAT_KEYS[value].label)}</span>
              <span className="block text-muted-foreground">{t(FORMAT_KEYS[value].about)}</span>
            </label>
          </div>
        ))}
      </fieldset>
      <p role="note" className="text-ui-sm">
        {t('workflow.runExchange.whatLeaves')}
      </p>
      {inCourse && <p className="text-ui-sm">{t('workflow.runExchange.inCourse')}</p>}
      <details className="text-ui-sm">
        <summary>{t('workflow.runExchange.helpTitle')}</summary>
        <p>{t('workflow.runExchange.helpFormats')}</p>
      </details>
      {exporting.saved !== null && (
        <p role="status" className="text-ui-sm">
          {t('workflow.runExchange.saved', { file: exporting.saved })}
        </p>
      )}
      <ErrorLine error={exporting.error} />
    </DialogFrame>
  );
}
