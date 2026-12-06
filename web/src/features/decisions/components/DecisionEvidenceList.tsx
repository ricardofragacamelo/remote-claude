import { useTranslation } from 'react-i18next';

import type { DecisionEvidence } from '../types/decision';

/** Opens a live session in the panel of its folder — what the route hands the box. */
export type SessionOpener = (target: {
  readonly folder: string;
  readonly sessionId: string;
}) => void;

export interface DecisionEvidenceListProps {
  readonly evidence: readonly DecisionEvidence[];
  readonly onOpenSession: SessionOpener;
}

/**
 * What backs a decision (B-14): a session opens its panel, when its folder is known; a `ref` the web
 * does not know how to open is shown as text — the plan that produces it teaches the screen later.
 */
export function DecisionEvidenceList({
  evidence,
  onOpenSession,
}: DecisionEvidenceListProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const folder = evidence.find((item) => item.kind === 'folder')?.ref ?? null;
  const shown = evidence.filter((item) => item.kind !== 'folder');

  if (shown.length === 0) {
    return null;
  }

  return (
    <ul className="flex flex-wrap gap-2 text-ui-xs" aria-label={t('decisions.card.evidence')}>
      {shown.map((item) => (
        <li key={`${item.kind}:${item.ref}`}>
          {item.kind === 'session' && folder !== null ? (
            <button
              type="button"
              className="text-primary underline"
              onClick={() => {
                onOpenSession({ folder, sessionId: item.ref });
              }}
            >
              {t('decisions.card.openSession')}
            </button>
          ) : (
            <span className="text-muted-foreground">
              {t('decisions.card.evidenceRef', { kind: item.kind, ref: item.ref })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
