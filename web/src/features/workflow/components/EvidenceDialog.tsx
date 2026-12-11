import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { useRunDiff, useRunLog } from '../hooks/useRunEvidence';

/** What backs an error or a batch: a log the run kept, or a diff — of a batch, or of the branch. */
export type RunEvidence =
  | { readonly kind: 'log'; readonly name: string }
  | { readonly kind: 'diff'; readonly item: number | null };

export interface EvidenceDialogProps {
  readonly runId: string;
  readonly evidence: RunEvidence;
  onClose(): void;
}

/** The text read, and whether it was cut — or the state of the read. */
interface Read {
  readonly text: string | undefined;
  readonly truncated: boolean;
  readonly isLoading: boolean;
  readonly error: Parameters<typeof LoadStatus>[0]['error'];
  retry(): void;
}

function useEvidence(runId: string, evidence: RunEvidence): Read {
  const log = useRunLog(runId, evidence.kind === 'log' ? evidence.name : null);
  const diff = useRunDiff(runId, evidence.kind === 'diff' ? evidence.item : undefined);
  const query = evidence.kind === 'log' ? log : diff;
  return {
    text: query.data?.text,
    truncated: query.data?.truncated === true,
    isLoading: query.isLoading,
    error: query.error,
    retry: () => {
      void query.refetch();
    },
  };
}

/** The title of the evidence, in the person's words. */
function titleOf(t: TFunction, evidence: RunEvidence): string {
  if (evidence.kind === 'log') {
    return t('workflow.evidence.logTitle', { name: evidence.name });
  }
  return evidence.item === null
    ? t('workflow.evidence.branchTitle')
    : t('workflow.evidence.diffTitle', { batch: evidence.item + 1 });
}

/**
 * "See the log", "See the diff" (plan 34, B-31, B-32, S-194): the text the run kept, as text — never
 * markup —, and said so when only its start and end were kept.
 */
export function EvidenceDialog({
  runId,
  evidence,
  onClose,
}: EvidenceDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const read = useEvidence(runId, evidence);
  return (
    <DialogFrame
      open
      onClose={onClose}
      title={titleOf(t, evidence)}
      description={t('workflow.evidence.description')}
      footer={
        <Button variant="outline" onClick={onClose}>
          {t('workflow.evidence.close')}
        </Button>
      }
    >
      {read.text === undefined ? (
        <LoadStatus
          isLoading={read.isLoading}
          error={read.error}
          loadingLabel={t('workflow.evidence.loading')}
          onRetry={read.retry}
        />
      ) : (
        <>
          {read.truncated && (
            <p role="note" className="text-ui-sm text-muted-foreground">
              {t(
                evidence.kind === 'log'
                  ? 'workflow.evidence.logTruncated'
                  : 'workflow.evidence.diffTruncated',
              )}
            </p>
          )}
          <textarea
            readOnly
            aria-label={titleOf(t, evidence)}
            className="h-[60vh] w-full resize-none rounded border border-border p-2 font-mono text-ui-xs"
            value={read.text === '' ? t('workflow.evidence.empty') : read.text}
          />
        </>
      )}
    </DialogFrame>
  );
}
