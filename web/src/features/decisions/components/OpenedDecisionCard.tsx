import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { useClock } from '@/shared/hooks/useClock';
import { useAnswerDecision } from '../hooks/useAnswerDecision';
import { EMPTY_DRAFT, choose, isComplete, typed, withOther } from '../lib/decision-answers';
import { endOf } from '../lib/decision-outcome';
import { useDecisionDrafts } from '../store/decision-drafts.store';
import { shortcutOf } from '../lib/decision-shortcuts';
import type { AnswerEnd } from '../lib/decision-outcome';
import type { Decision, DecisionDraft } from '../types/decision';
import { DecisionEvidenceList } from './DecisionEvidenceList';
import type { SessionOpener } from './DecisionEvidenceList';
import { DecisionOutcome } from './DecisionOutcome';
import { DecisionQuestionField } from './DecisionQuestionField';

/** The renderer of markdown, on demand — the context is the only thing here that needs it. */
const Markdown = lazy(() =>
  import('@/shared/components/markdown/Markdown').then((module) => ({ default: module.Markdown })),
);

export interface OpenedDecisionCardProps {
  readonly decision: Decision;
  readonly onOpenSession: SessionOpener;
}

/**
 * A decision opened by whoever needed the answer (B-14): what it is about, its questions, the evidence,
 * and "Answer" — enabled only with every question answered. The shortcuts work **only with the focus
 * on an option of the card** (D-18): a digit chooses an option of that question, `Enter` answers.
 */
export function OpenedDecisionCard({
  decision,
  onOpenSession,
}: OpenedDecisionCardProps): React.JSX.Element {
  const { t } = useTranslation();
  const draft = useDecisionDrafts((state) => state.drafts[decision.id]) ?? EMPTY_DRAFT;
  const save = useDecisionDrafts((state) => state.save);
  const { answering, end, answer } = useAnswerDecision(decision);
  const now = useClock(end !== null || decision.status !== 'open');
  const shown = end ?? endOf(decision);
  const closed = isClosed(shown);
  const complete = isComplete(decision, draft);

  const update = (next: DecisionDraft): void => {
    save(decision.id, next);
  };

  return (
    <article
      className="flex flex-col gap-3 rounded-lg border bg-card p-3"
      aria-labelledby={`decision-${decision.id}`}
    >
      <h3 id={`decision-${decision.id}`} className="text-ui-base font-semibold">
        {decision.title}
      </h3>
      {decision.context === null ? null : (
        <Suspense fallback={<p className="text-ui-sm">{decision.context}</p>}>
          <Markdown source={decision.context} />
        </Suspense>
      )}
      <DecisionEvidenceList evidence={decision.evidence} onOpenSession={onOpenSession} />
      {decision.questions.map((question) => (
        <DecisionQuestionField
          key={question.id}
          question={question}
          draft={draft}
          disabled={closed || answering}
          onChoose={(option) => {
            update(choose(draft, question, option));
          }}
          onText={(text) => {
            update(typed(draft, question.id, text));
          }}
          onOther={(other) => {
            update(withOther(draft, question, other));
          }}
          onKey={(key) => {
            const shortcut = shortcutOf(key, question, complete);
            if (shortcut?.kind === 'choose') {
              update(choose(draft, question, shortcut.option));
            } else if (shortcut?.kind === 'answer') {
              answer(draft);
            }
            return shortcut !== null;
          }}
        />
      ))}
      {shown === null ? null : <DecisionOutcome end={shown} now={new Date(now)} />}
      {closed ? null : (
        <div>
          <Button
            type="button"
            disabled={!complete || answering}
            onClick={() => {
              answer(draft);
            }}
          >
            {answering ? t('decisions.card.answering') : t('decisions.card.answer')}
          </Button>
        </div>
      )}
    </article>
  );
}

/** Whether how a decision ended leaves nothing to answer — a failure keeps the card open. */
function isClosed(end: AnswerEnd | null): boolean {
  return end !== null && end.kind !== 'failed' && end.kind !== 'invalid';
}
