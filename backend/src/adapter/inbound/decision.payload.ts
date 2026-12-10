import type { DecisionViewPayload } from '@remote-claude/contracts';

import type { DecisionView } from '@application/decision';

/** One decision, as the contract's `Decision`: dates as ISO-8601, absent answers fields left out. */
export function toDecisionPayload(view: DecisionView): DecisionViewPayload {
  return {
    id: view.id,
    source: view.source,
    sourceRef: view.sourceRef === null ? null : { ...view.sourceRef },
    title: view.title,
    titleKey: view.titleKey ?? null,
    ...(view.titleParams === undefined || view.titleParams === null
      ? {}
      : { titleParams: { ...view.titleParams } }),
    context: view.context,
    questions: view.questions.map((question) => ({
      ...question,
      ...(question.items === undefined ? {} : { items: [...question.items] }),
      options: question.options.map((option) => ({ ...option })),
      recommendation:
        question.recommendation === null
          ? null
          : {
              ...question.recommendation,
              ...(question.recommendation.options === undefined
                ? {}
                : { options: [...question.recommendation.options] }),
            },
    })),
    evidence: view.evidence.map((item) => ({ ...item })),
    blocks: view.blocks,
    deadline: iso(view.deadline),
    onDeadline: view.onDeadline,
    status: view.status,
    answer: view.answer.map((answer) => ({
      questionId: answer.questionId,
      selected: [...answer.selected],
      ...(answer.text === null ? {} : { text: answer.text }),
      ...(answer.other === null ? {} : { other: answer.other }),
      ...(answer.items === undefined ? {} : { items: [...answer.items] }),
    })),
    answeredBy: view.answeredBy,
    answeredFrom: view.answeredFrom,
    answeredByDeviceId: view.answeredByDeviceId,
    answeredAt: iso(view.answeredAt),
    closedReason: view.closedReason,
    seenAt: iso(view.seenAt),
    createdAt: view.createdAt.toISOString(),
    session: view.session,
    permissionRequestId: view.permissionRequestId,
    request: view.request === null ? null : { ...view.request },
  };
}

function iso(date: Date | null): string | null {
  return date === null ? null : date.toISOString();
}
