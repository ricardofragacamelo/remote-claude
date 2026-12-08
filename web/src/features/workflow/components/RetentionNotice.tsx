import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';

const DAY_MS = 86_400_000;

export interface RetentionNoticeProps {
  readonly retention: WorkflowRun['retention'];
  /** "Export the package" — the shortcut the notice offers (D-09). */
  onExportBundle(): void;
  /** Now — a test fixes it. */
  readonly now?: number;
}

/**
 * The run is about to leave by its workflow's `runs.keep` (plan 33, B-22, S-127): "leaves in N
 * days" — the server says it from seven days before —, or "leaves with the next run of this
 * workflow"; with the shortcut to export the package. Nothing when it does not leave soon.
 */
export function RetentionNotice({
  retention = null,
  onExportBundle,
  now,
}: RetentionNoticeProps): React.JSX.Element | null {
  const { t } = useTranslation();
  // The instant it was drawn — counted once, not at every render.
  const [drawnAt] = useState(() => now ?? Date.now());
  if (retention === null) {
    return null;
  }
  const text =
    retention.leavesAt === null
      ? t('workflow.runRetention.nextRun')
      : t('workflow.runRetention.inDays', {
          count: Math.max(0, Math.ceil((Date.parse(retention.leavesAt) - drawnAt) / DAY_MS)),
        });
  return (
    <div
      role="note"
      className="flex flex-wrap items-center gap-2 rounded border border-border p-2 text-ui-sm"
    >
      <span>{text}</span>
      <Button variant="outline" onClick={onExportBundle}>
        {t('workflow.runRetention.export')}
      </Button>
    </div>
  );
}
