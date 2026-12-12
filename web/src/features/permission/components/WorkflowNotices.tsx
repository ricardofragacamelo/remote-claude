import { useTranslation } from 'react-i18next';

import type { HandOver, PermissionRequest, WorkflowRef } from '../types/permission';

/**
 * "Being answered by the workflow «name»" (plan 35, B-21, D-05): a workflow the person turned on took
 * this question or plan, and no push went out. The card stays answerable — the person may answer
 * first, and their answer wins.
 */
export function HandledByWorkflowBanner(props: {
  readonly workflow: WorkflowRef;
}): React.JSX.Element {
  const { t } = useTranslation();
  const name = props.workflow.workflowName;

  return (
    <p role="status" className="rounded-md bg-muted px-3 py-2 text-ui-xs" data-handled-by-workflow>
      {t('permission.workflow.handling', { workflow: name })}
    </p>
  );
}

/** What a recommendation says it would answer: the labels of a question, or approve / reject. */
function choiceOf(handOver: HandOver, t: ReturnType<typeof useTranslation>['t']): string | null {
  const recommendation = handOver.recommendation;
  if (recommendation === null) {
    return null;
  }
  if (recommendation.decision !== null) {
    return t(`permission.workflow.${recommendation.decision}`);
  }
  return (recommendation.answers ?? [])
    .flatMap((answer) => [...answer.selected, ...(answer.other === null ? [] : [answer.other])])
    .join(', ');
}

/**
 * Why the request came back from a workflow, and what it would have answered (plan 35, D-24): above
 * the options, the reason translated, the choice, why — the agent's text, shown as text — and how
 * sure it was. The choice is pre-selected on the card; one touch confirms it.
 */
export function WorkflowRecommendation({
  handOver,
}: {
  readonly handOver: HandOver;
}): React.JSX.Element {
  const { t } = useTranslation();
  const recommendation = handOver.recommendation;
  const choice = choiceOf(handOver, t);
  const workflows = handOver.conflict.map((workflow) => workflow.workflowName).join(', ');

  return (
    <section
      aria-label={t('permission.workflow.recommended')}
      className="flex flex-col gap-1 rounded-md border border-border px-3 py-2 text-ui-xs"
      data-workflow-recommendation
    >
      <p>{t(`permission.handedOver.${handOver.reason}`, { workflows })}</p>
      {recommendation !== null && choice !== null && (
        <>
          <p className="font-semibold">
            {t('permission.workflow.choice', {
              choice,
              confidence: t(`permission.confidence.${recommendation.confidence}`),
            })}
          </p>
          {recommendation.why !== null && (
            <p className="whitespace-pre-wrap">{recommendation.why}</p>
          )}
        </>
      )}
    </section>
  );
}

/** The two notices a card of a question or a plan may carry — none on any other request. */
export function WorkflowNotices({
  request,
}: {
  readonly request: PermissionRequest;
}): React.JSX.Element | null {
  if (request.handledBy !== null) {
    return <HandledByWorkflowBanner workflow={request.handledBy} />;
  }
  return request.handedOver === null ? null : (
    <WorkflowRecommendation handOver={request.handedOver} />
  );
}
