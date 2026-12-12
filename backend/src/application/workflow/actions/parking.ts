import { decides } from '@domain/workflow';
import type { Handoff } from '@domain/workflow';
import type {
  ActionContext,
  PendingInteraction,
  StepSession,
  WaitFact,
} from '../ports/workflow-action.port';

/** The keys of the decision a parked session leaves, and of its questions (plan 34, D-41). */
export const PARKED_KEYS = {
  title: 'workflow.decision.parkedTitle',
  plan: 'workflow.parked.planPrompt',
  permission: 'workflow.parked.permissionPrompt',
  approve: 'workflow.parked.approve',
  reject: 'workflow.parked.reject',
} as const;

/** What a step keeps of its parked session while it waits (`output.parked`). */
export interface Parked {
  readonly interaction: PendingInteraction;
  readonly session: StepSession;
  readonly since: string;
  /** An answer that came while another batch ran, kept for when this one goes on (B-25). */
  readonly answer?: Readonly<Record<string, unknown>>;
}

/**
 * The questions a batch's note leaves for a person (`needsDecision`, plan 34, S-157), as a parked
 * question of its conversation: `balanced` lets the batches that do not wait for it go on;
 * `supervised` holds the run. `null` with none, or when the profile has someone else answer them.
 */
export function noteQuestions(
  output: Readonly<Record<string, unknown>> | null,
  context: ActionContext,
): PendingInteraction | null {
  const handoff = output?.['handoff'] as Handoff | undefined;
  if (handoff === undefined || handoff.needsDecision.length === 0) {
    return null;
  }
  const choice = decides(context.definition.autonomy, 'needsDecision');
  return {
    requestId: `note:${context.run.id}:${String(context.seq)}`,
    kind: 'question',
    fromNote: true,
    // Only `humanNonBlocking` lets the run go on while the person decides (plan 34, D-22).
    blocksRun: choice !== 'humanNonBlocking',
    questions: handoff.needsDecision.map((question) => ({
      prompt: question.question,
      multiSelect: false,
      options: question.options.map((option) => option.label),
      recommended: question.recommended,
      why: question.why,
    })),
  };
}

/** What [context]'s entry parked, when it did. */
export function parkedOf(context: ActionContext): Parked | null {
  const own = context.run.steps.find((entry) => entry.seq === context.seq);
  const parked = own?.output?.['parked'];
  return typeof parked === 'object' && parked !== null ? (parked as Parked) : null;
}

/**
 * Options named by their labels (`o1`…), with the one recommended — when it is one of them — and why:
 * what an agent asks a person, by a note, a review or a parked question.
 */
export function labelledOptions(
  options: readonly string[],
  recommended: string | null,
  why: string | null,
): {
  readonly options: readonly { readonly id: string; readonly label: string }[];
  readonly recommendation?: { readonly option: string; readonly why?: string };
} {
  const chosen = recommended === null ? -1 : options.indexOf(recommended);
  return {
    options: options.map((label, at) => ({ id: `o${String(at + 1)}`, label })),
    ...(chosen < 0
      ? {}
      : {
          recommendation: {
            option: `o${String(chosen + 1)}`,
            ...(why === null ? {} : { why }),
          },
        }),
  };
}

/** The questions of the decision a parked session leaves: what it asked, as the box takes it. */
export function parkedQuestions(
  interaction: PendingInteraction,
): readonly Readonly<Record<string, unknown>>[] {
  if (interaction.kind === 'question') {
    return (interaction.questions ?? []).map((question, index) => {
      return {
        id: `q${String(index + 1)}`,
        prompt: question.prompt,
        kind: question.multiSelect ? 'multi' : 'single',
        ...labelledOptions(question.options, question.recommended ?? null, question.why ?? null),
      };
    });
  }
  const promptKey = interaction.kind === 'plan' ? PARKED_KEYS.plan : PARKED_KEYS.permission;
  const subject = interaction.permission;
  return [
    {
      id: interaction.kind,
      prompt: promptKey,
      promptKey,
      ...(subject === undefined
        ? {}
        : { promptParams: { kind: subject.kind, subject: subject.subject } }),
      kind: 'single',
      options: [
        { id: 'approve', label: PARKED_KEYS.approve, labelKey: PARKED_KEYS.approve },
        {
          id: 'reject',
          label: PARKED_KEYS.reject,
          labelKey: PARKED_KEYS.reject,
          needsText: interaction.kind === 'plan',
        },
      ],
    },
  ];
}

interface Answer {
  readonly questionId: string;
  readonly selected: readonly string[];
  readonly text?: string | null;
}

function answersOf(fact: WaitFact): readonly Answer[] {
  return (fact.data['answers'] ?? []) as readonly Answer[];
}

/**
 * What the reopened conversation is told (D-01, measured by the F0 spike): the answer to its
 * question; its plan approved, or rejected with why; its call approved, or refused. `approved` says
 * whether the call it will ask again may run.
 */
export function answerPrompt(
  interaction: PendingInteraction,
  fact: WaitFact,
): { readonly text: string; readonly approved: boolean } {
  const answers = answersOf(fact);
  return interaction.kind === 'question'
    ? { text: questionsAnswered(interaction, answers), approved: true }
    : verdict(interaction, answers[0]);
}

/** The answers to each question, in the words of its options. */
function questionsAnswered(interaction: PendingInteraction, answers: readonly Answer[]): string {
  const lines = (interaction.questions ?? []).map((question, index) => {
    const answer = answers.find((candidate) => candidate.questionId === `q${String(index + 1)}`);
    const labels = (answer?.selected ?? []).map(
      (id) => question.options[Number(id.slice(1)) - 1] ?? id,
    );
    const free = answer?.text ?? '';
    const said = [...labels, ...(free === '' ? [] : [free])].join(', ');
    return `The answer to your question «${question.prompt}»: «${said}».`;
  });
  return `${lines.join('\n')}\nContinue.`;
}

/** A plan or a call, approved or not. */
function verdict(
  interaction: PendingInteraction,
  answer: Answer | undefined,
): { readonly text: string; readonly approved: boolean } {
  const approved = answer?.selected[0] === 'approve';
  if (interaction.kind === 'plan') {
    const text = approved
      ? 'Your plan was approved. Continue.'
      : `Your plan was rejected: «${answer?.text ?? ''}». Revise it and present it again.`;
    return { text, approved };
  }
  const call = callOf(interaction);
  const text = approved
    ? `Your request to use ${call} was approved. Continue.`
    : `Your request to use ${call} was refused. Continue without it.`;
  return { text, approved };
}

/** The call a parked permission asked for, in a few words. */
function callOf(interaction: PendingInteraction): string {
  const permission = interaction.permission;
  return permission === undefined ? 'tool' : `${permission.kind} «${permission.subject}»`;
}
