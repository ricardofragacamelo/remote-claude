import { useTranslation } from 'react-i18next';
import type { WorkflowRun } from '@remote-claude/contracts';

import { inCourse } from '../lib/run-state';

export interface ImportedRunBadgeProps {
  readonly origin: WorkflowRun['origin'];
  readonly status: string;
  /** Where it came from — the panel has it; a row of the list does not. */
  readonly imported?: WorkflowRun['imported'];
}

/**
 * The mark of an imported run (plan 33, B-22, S-122, S-123): history from another installation,
 * read-only — the file and when, where the panel knows them, and "it was in course when it was
 * exported" when its state is not a final one. Nothing for a run that ran here.
 */
export function ImportedRunBadge({
  origin,
  status,
  imported = null,
}: ImportedRunBadgeProps): React.JSX.Element | null {
  const { t, i18n } = useTranslation();
  if (origin !== 'imported') {
    return null;
  }
  const at =
    imported === null
      ? null
      : new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short', timeStyle: 'short' }).format(
          new Date(imported.importedAt),
        );
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-ui-sm" data-origin="imported">
      <span className="rounded border border-border px-1 font-medium">
        {t('workflow.runImported.badge')}
      </span>
      {imported !== null && at !== null && (
        <span>
          {imported.fileName === null
            ? t('workflow.runImported.when', { at })
            : t('workflow.runImported.from', { file: imported.fileName, at })}
        </span>
      )}
      {inCourse(status) && <span>{t('workflow.runImported.wasInCourse')}</span>}
    </span>
  );
}
