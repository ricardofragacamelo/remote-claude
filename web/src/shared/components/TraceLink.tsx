import { Copy, ScrollText } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useCopy } from '@/shared/hooks/useCopy';
import { useTraceDestination } from '@/shared/hooks/useTraceDestination';

/** A small action beside the trace: 44 px under `md`, dense above it. */
const ACTION =
  'inline-flex min-h-touch items-center gap-1 rounded-md px-2 text-ui-sm hover:bg-accent md:min-h-7';

export interface TraceLinkProps {
  readonly traceId: string;
}

/**
 * The trace of an error, and where it leads (plan 18, B-20, S-73): the id itself, "copy trace id"
 * for everybody — somebody who does not operate hands it to whoever does —, and "see in the logs"
 * for an operator, which opens the backend's lines of that trace. It is what finally gives the
 * `traceId` every error envelope carried a destination.
 */
export function TraceLink({ traceId }: TraceLinkProps): React.JSX.Element {
  const { t } = useTranslation();
  const { state, copy } = useCopy(traceId);
  const open = useTraceDestination((current) => current.open);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="font-code text-ui-xs text-muted-foreground">
        {t('common.error.traceLabel', { traceId })}
      </p>
      <button
        type="button"
        className={ACTION}
        onClick={() => {
          copy();
        }}
      >
        <Copy className="size-3.5" aria-hidden />
        {t('common.trace.copy')}
      </button>
      {open !== null && (
        <button
          type="button"
          className={ACTION}
          onClick={() => {
            open(traceId);
          }}
        >
          <ScrollText className="size-3.5" aria-hidden />
          {t('common.trace.seeLogs')}
        </button>
      )}
      {state !== 'idle' && (
        <span role="status" className="text-ui-xs text-muted-foreground">
          {state === 'copied' ? t('common.trace.copied') : t('common.trace.copyFailed')}
        </span>
      )}
    </div>
  );
}
