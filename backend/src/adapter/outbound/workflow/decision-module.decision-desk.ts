import type {
  CloseDecisionUseCase,
  DecisionView,
  OpenDecisionUseCase,
  ReadDecisionsUseCase,
} from '@application/decision';
import { WORKFLOW_DECISION_SOURCE } from '@application/workflow';
import type { DecisionDesk, RunDecisionFact, WorkflowDecisionRequest } from '@application/workflow';
import { UserId } from '@domain/auth';
import type {
  DecisionConfidence,
  DecisionOption,
  DecisionQuestion,
  DecisionQuestionKind,
  DecisionRecommendation,
} from '@domain/decision';
import type { Logger } from '@shared/logging/logger';

type Raw = Readonly<Record<string, unknown>>;

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** An option as the workflow writes it — a label, or the whole option — in the box's shape. */
function optionOf(raw: unknown, index: number): DecisionOption {
  const option: Raw = typeof raw === 'string' ? { label: raw } : (raw as Raw);
  return {
    id: text(option['id']) ?? `o${String(index + 1)}`,
    label: text(option['label']) ?? '',
    description: text(option['description']),
    consequence: text(option['consequence']),
    needsText: option['needsText'] === true,
    prefill: text(option['prefill']),
    ...(text(option['labelKey']) === null ? {} : { labelKey: option['labelKey'] as string }),
    ...(text(option['consequenceKey']) === null
      ? {}
      : { consequenceKey: option['consequenceKey'] as string }),
  };
}

/** The option an author named by id or by label — the box knows only ids. */
function optionId(options: readonly DecisionOption[], named: string): string {
  return options.find((option) => option.id === named || option.label === named)?.id ?? named;
}

function recommendationOf(
  raw: unknown,
  options: readonly DecisionOption[],
): DecisionRecommendation | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const given = raw as Raw;
  const option = text(given['option']);
  const chosen = Array.isArray(given['options']) ? (given['options'] as string[]) : null;
  const confidence = text(given['confidence']) ?? 'medium';
  return {
    ...(option === null ? {} : { option: optionId(options, option) }),
    ...(chosen === null ? {} : { options: chosen.map((name) => optionId(options, name)) }),
    ...(text(given['text']) === null ? {} : { text: given['text'] as string }),
    why: text(given['why']) ?? '',
    confidence: confidence as DecisionConfidence,
  };
}

/** The keys of a question the engine wrote itself (plan 34, D-41): its prompt's, and their parameters. */
function promptKeysOf(raw: Raw): Partial<Pick<DecisionQuestion, 'promptKey' | 'promptParams'>> {
  const key = text(raw['promptKey']);
  const params = raw['promptParams'];
  return {
    ...(key === null ? {} : { promptKey: key }),
    ...(typeof params === 'object' && params !== null
      ? { promptParams: params as Record<string, string> }
      : {}),
  };
}

/** What a `list` carries (plan 34, B-08): the items read from the run, the ceiling, the warning. */
function listOf(raw: Raw): Partial<Pick<DecisionQuestion, 'items' | 'itemsMax' | 'itemsNotice'>> {
  const notice = raw['itemsNotice'];
  return {
    ...(Array.isArray(raw['items']) ? { items: raw['items'] as string[] } : {}),
    ...(typeof raw['itemsMax'] === 'number' ? { itemsMax: raw['itemsMax'] } : {}),
    ...(notice === 'empty' || notice === 'tooMany' ? { itemsNotice: notice } : {}),
  };
}

/** A question as the workflow writes it (§10.2), drawn in the box's shape. */
export function questionOf(raw: Raw, index: number): DecisionQuestion {
  const options = Array.isArray(raw['options']) ? (raw['options'] as unknown[]).map(optionOf) : [];
  const kind = text(raw['kind']) ?? (options.length > 0 ? 'single' : 'text');
  return {
    id: text(raw['id']) ?? `q${String(index + 1)}`,
    prompt: text(raw['prompt']) ?? '',
    ...promptKeysOf(raw),
    kind: kind as DecisionQuestionKind,
    options,
    allowOther: raw['allowOther'] === true,
    recommendation: recommendationOf(raw['recommendation'], options),
    ...listOf(raw),
  };
}

/**
 * The box of plan 31, as a run opens a decision in it (plan 32, B-28, D-27): the questions in the
 * box's shape, the source `workflow` with the run and the step for the answer to find its way back,
 * and the entry of the step as the key — the same entry, the same decision.
 */
export class DecisionModuleDecisionDesk implements DecisionDesk {
  constructor(
    private readonly opening: OpenDecisionUseCase,
    private readonly reading: ReadDecisionsUseCase,
    private readonly logger: Logger,
    private readonly closing: CloseDecisionUseCase,
  ) {}

  async supersede(decisionId: string, reason: string): Promise<void> {
    this.logger.debug(
      { op: 'workflow.decision', layer: 'adapter', decisionId, reason },
      'a decision of a run is withdrawn',
    );
    await this.closing.supersede(decisionId, reason);
  }

  async read(userId: string, ids: readonly string[]): Promise<readonly RunDecisionFact[]> {
    const owner = UserId.create(userId);
    const facts: RunDecisionFact[] = [];
    for (const id of ids) {
      try {
        facts.push(factOf(await this.reading.one(owner, id)));
      } catch (error) {
        // Gone from the box (its own retention): the record says nothing of it, rather than fail.
        this.logger.debug(
          { op: 'workflow.decision', layer: 'adapter', decisionId: id, err: error },
          'a decision of a run is no longer in the box',
        );
      }
    }
    return facts;
  }

  async open(request: WorkflowDecisionRequest): Promise<string> {
    const fields = {
      op: 'workflow.decision',
      layer: 'adapter',
      runId: request.runId,
      step: request.step,
      seq: request.seq,
      questions: request.questions.length,
    };
    this.logger.debug(fields, 'a step of a run opens a decision');
    const view = await this.opening.execute({
      userId: UserId.create(request.userId),
      source: WORKFLOW_DECISION_SOURCE,
      sourceRef: {
        runId: request.runId,
        workflow: request.workflowName,
        step: request.step,
        seq: request.seq,
        ...(request.escalation === true ? { escalation: true } : {}),
      },
      // An escalation has a key of its own: the step it escalates may have opened one of its own.
      idempotencyKey: `workflow:${request.runId}:${String(request.seq)}:${request.escalation === true ? 'escalation' : String(request.attempt)}`,
      title: request.title,
      ...(request.titleKey === undefined ? {} : { titleKey: request.titleKey }),
      ...(request.titleParams === undefined ? {} : { titleParams: request.titleParams }),
      context: request.context,
      questions: request.questions.map(questionOf),
      evidence: request.evidence.map((item) => ({ kind: item.kind, ref: item.ref })),
      blocks: request.blocks,
      deadline: request.deadline,
      onDeadline: request.onDeadline,
    });
    this.logger.debug({ ...fields, decisionId: view.id }, 'the decision of a step is open');
    return view.id;
  }
}

/** A decision, as a run's record shows it. */
function factOf(view: DecisionView): RunDecisionFact {
  return {
    id: view.id,
    title: view.title,
    titleKey: view.titleKey ?? null,
    titleParams: view.titleParams ?? null,
    status: view.status,
    answers: view.status === 'answered' ? view.answer.map((answer) => ({ ...answer })) : null,
    by: view.answeredBy,
    from: view.answeredFrom,
    at: view.answeredAt,
  };
}
