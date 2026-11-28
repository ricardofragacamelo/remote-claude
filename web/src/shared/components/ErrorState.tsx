import { useTranslation } from 'react-i18next';

import { TraceLink } from '@/shared/components/TraceLink';
import { Button } from '@/shared/components/ui/button';
import type { AppError } from '@/shared/api/errors';

export interface ErrorStateProps {
  readonly error: AppError;
  readonly onRetry?: () => void;

  /** What the recovery is called, when it is not "try again" — "reconnect". Translated. */
  readonly retryLabel?: string;
}

/**
 * The error state of a screen.
 *
 * It shows the translated message and the **trace**, which is what turns "it broke" into a report
 * somebody can find in the log — copied by anybody, and opened in the backend's log by an operator
 * (`TraceLink`, plan 18, B-20). It reacts to `error.code`, never to an HTTP status — the status
 * stopped existing at `api.ts`.
 */
export function ErrorState({ error, onRetry, retryLabel }: ErrorStateProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-lg border border-destructive p-6"
    >
      <p className="text-sm text-destructive">{t(error.messageKey, error.params)}</p>
      <TraceLink traceId={error.traceId} />
      {onRetry !== undefined && (
        <Button variant="outline" onClick={onRetry}>
          {retryLabel ?? t('common.action.retry')}
        </Button>
      )}
    </div>
  );
}
