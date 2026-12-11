import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { EvidenceDialog } from '@/features/workflow';
import type { RunEvidence } from '@/features/workflow';
import type { DecisionEvidence } from '../types/decision';

/** Opens a live session in the panel of its folder — what the route hands the box. */
export type SessionOpener = (target: {
  readonly folder: string;
  readonly sessionId: string;
}) => void;

export interface DecisionEvidenceListProps {
  readonly evidence: readonly DecisionEvidence[];
  /** The run a decision of a workflow belongs to — where its log and its diff are read (plan 34). */
  readonly runId?: string | null;
  readonly onOpenSession: SessionOpener;
}

/** The evidence a run's log or diff is, read from [runId] — `null` for any other. */
function runEvidenceOf(item: DecisionEvidence): RunEvidence | null {
  if (item.kind === 'verification') {
    return { kind: 'log', name: item.ref };
  }
  const index = Number(item.ref);
  return item.kind === 'diff' && Number.isInteger(index) ? { kind: 'diff', item: index } : null;
}

/** The words of the button that opens each evidence of a run — named in full for the i18n check. */
const RUN_EVIDENCE_KEYS: Readonly<Record<RunEvidence['kind'], string>> = {
  log: 'decisions.card.seeLog',
  diff: 'decisions.card.seeDiff',
};

/**
 * What backs a decision (B-14): a session opens its panel, when its folder is known; the log of a
 * verification and the diff of a batch open over the box (plan 34, B-32, S-194); a `ref` the web does
 * not know how to open is shown as text.
 */
export function DecisionEvidenceList({
  evidence,
  runId = null,
  onOpenSession,
}: DecisionEvidenceListProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const [opened, setOpened] = useState<RunEvidence | null>(null);
  const folder = evidence.find((item) => item.kind === 'folder')?.ref ?? null;
  const shown = evidence.filter((item) => item.kind !== 'folder');

  if (shown.length === 0) {
    return null;
  }

  return (
    <>
      <ul className="flex flex-wrap gap-2 text-ui-xs" aria-label={t('decisions.card.evidence')}>
        {shown.map((item) => (
          <li key={`${item.kind}:${item.ref}`}>
            <EvidenceItem
              item={item}
              folder={folder}
              runId={runId}
              onOpenSession={onOpenSession}
              onOpenRunEvidence={setOpened}
            />
          </li>
        ))}
      </ul>
      {opened !== null && runId !== null && (
        <EvidenceDialog runId={runId} evidence={opened} onClose={() => setOpened(null)} />
      )}
    </>
  );
}

function EvidenceItem({
  item,
  folder,
  runId,
  onOpenSession,
  onOpenRunEvidence,
}: {
  readonly item: DecisionEvidence;
  readonly folder: string | null;
  readonly runId: string | null;
  readonly onOpenSession: SessionOpener;
  onOpenRunEvidence(evidence: RunEvidence): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const ofRun = runId === null ? null : runEvidenceOf(item);
  if (item.kind === 'session' && folder !== null) {
    return (
      <button
        type="button"
        className="text-primary underline"
        onClick={() => {
          onOpenSession({ folder, sessionId: item.ref });
        }}
      >
        {t('decisions.card.openSession')}
      </button>
    );
  }
  if (ofRun !== null) {
    return (
      <button
        type="button"
        className="text-primary underline"
        onClick={() => onOpenRunEvidence(ofRun)}
      >
        {t(RUN_EVIDENCE_KEYS[ofRun.kind])}
      </button>
    );
  }
  return (
    <span className="text-muted-foreground">
      {t('decisions.card.evidenceRef', { kind: item.kind, ref: item.ref })}
    </span>
  );
}
