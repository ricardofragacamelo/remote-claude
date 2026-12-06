import { useState } from 'react';
import { FileDiff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { DiffHunks } from '@/shared/components/DiffHunks';
import { ErrorState } from '@/shared/components/ErrorState';
import { Button } from '@/shared/components/ui/button';
import { useAuditDiff } from '../hooks/useAuditDetail';

/** The kinds of call whose diff the trail can show: the ones that write a file. */
const WRITES = new Set(['file.edit', 'file.write']);

export interface InvocationDiffProps {
  readonly invocationId: string;
  readonly kind: string;
  /** Its session runs now: the full diff, with the files around the call, is there (S-123). */
  readonly sessionLive: boolean;
  onOpenSession(): void;
}

/**
 * What a call that wrote a file changed (plan 14, B-28): the diff the backend builds from the recorded
 * input — never from the input read here. The trail keeps the call, not the files, so the file before
 * it is unknown, and that is said; with the session still running, the full diff is one click away.
 */
export function InvocationDiff({
  invocationId,
  kind,
  sessionLive,
  onOpenSession,
}: InvocationDiffProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const diff = useAuditDiff(invocationId, open);

  if (!WRITES.has(kind)) {
    return null;
  }

  return (
    <section aria-labelledby="audit-diff" className="flex flex-col gap-2">
      <h2 id="audit-diff" className="font-ui text-ui-xs uppercase text-muted-foreground">
        {t('audit.diff.title')}
      </h2>
      {!open && (
        <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
          <FileDiff aria-hidden className="size-3.5" />
          {t('audit.diff.show')}
        </Button>
      )}
      {open && diff.error !== null && <ErrorState error={diff.error} onRetry={diff.reload} />}
      {open && diff.isLoading && (
        <p className="text-ui-sm text-muted-foreground">{t('audit.diff.loading')}</p>
      )}
      {diff.data !== null && (
        <>
          <p className="text-ui-xs text-muted-foreground">{t('audit.diff.fromTrail')}</p>
          <DiffHunks
            hunks={diff.data.hunks}
            label={t('audit.diff.label', { path: diff.data.path })}
          />
        </>
      )}
      {sessionLive && (
        <Button variant="outline" className="self-start" onClick={onOpenSession}>
          {t('audit.diff.openSession')}
        </Button>
      )}
    </section>
  );
}
