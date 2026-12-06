import type { AuditHelpPart } from './audit-help';
import type { AuditInvocation, AuditInvocationStep } from '@remote-claude/contracts';

import {
  MEANING_DECISION_KEYS,
  MEANING_OUTCOME_KEYS,
  STORY_DECISION_KEYS,
  STORY_OUTCOME_KEYS,
} from './audit-labels';

/**
 * One beat of an invocation's story: a key of `audit.story.*` and what fills it (plan 14, B-21). The
 * screen translates and joins them — "Recorded at 22:43:07 → approved by you, on the phone «Pixel 8»,
 * at 22:43:12 → ran in 1.2 s and exited with code 1".
 */
export interface StoryBeat {
  readonly key: string;
  readonly params: Readonly<Record<string, string | number>>;
  /** The instant the beat happened at, for the screen to write in the reader's time. */
  readonly at: string | null;
}

/** How a decision was taken, as the story and its meaning tell it (S-91, S-92). */
export type DecisionVariant =
  | 'byRule'
  | 'bySessionRule'
  | 'byMode'
  | 'nobodyInTime'
  | 'byYouPhone'
  | 'byYouWeb'
  | 'unknown'
  | 'notAsked'
  | 'awaiting';

/** The decision of an invocation, from its decision line — or from its state, without one. */
export function decisionVariant(
  invocation: AuditInvocation,
  decided: AuditInvocationStep | undefined,
): DecisionVariant {
  if (decided === undefined) {
    return invocation.decision.state === 'awaiting' ? 'awaiting' : 'notAsked';
  }
  if (decided.auto === null) {
    // A decision written before the trail kept its verdict says so, and invents no link (S-92).
    return 'unknown';
  }
  if (!decided.auto) {
    return decided.resolvedFrom === 'mobile' ? 'byYouPhone' : 'byYouWeb';
  }
  if (decided.ruleId !== null) {
    return 'byRule';
  }
  if (decided.scope === 'session') {
    return 'bySessionRule';
  }
  return decided.step === 'denied' ? 'nobodyInTime' : 'byMode';
}

function decisionBeat(
  invocation: AuditInvocation,
  decided: AuditInvocationStep | undefined,
): StoryBeat {
  const variant = decisionVariant(invocation, decided);
  const allowed = decided?.step === 'allowed';
  const device = variant === 'byYouPhone' ? deviceNameOf(decided) : null;
  const params: Record<string, string | number> = {
    verdict: allowed ? 'allowed' : 'denied',
    ...(device === null ? {} : { device }),
  };
  const named = variant === 'byYouPhone' && device === null ? 'byYouPhoneUnnamed' : variant;
  return {
    key: STORY_DECISION_KEYS[
      `${named}${verdictSuffix(decided)}` as keyof typeof STORY_DECISION_KEYS
    ],
    params,
    at: decided?.at ?? null,
  };
}

/** The name of the phone that answered, when the trail knows it. */
function deviceNameOf(decided: AuditInvocationStep | undefined): string | null {
  return decided?.deviceName ?? null;
}

/** The verdict a decision key ends with — none while nobody decided. */
function verdictSuffix(decided: AuditInvocationStep | undefined): '' | 'Allowed' | 'Denied' {
  if (decided === undefined) {
    return '';
  }
  return decided.step === 'allowed' ? 'Allowed' : 'Denied';
}

function outcomeBeats(invocation: AuditInvocation): StoryBeat[] {
  const { state, durationMs, exitCode, at } = invocation.outcome;
  const duration = durationMs ?? -1;
  const beats: StoryBeat[] = [
    {
      key: STORY_OUTCOME_KEYS[
        `${state}${durationMs === null ? '' : 'Timed'}` as keyof typeof STORY_OUTCOME_KEYS
      ],
      params: duration >= 0 ? { durationMs: duration } : {},
      at,
    },
  ];
  if (exitCode !== null) {
    beats.push({ key: 'audit.storyOutcome.exitCode', params: { code: exitCode }, at: null });
  }
  return beats;
}

/**
 * The story of an invocation, in the order it happened — recorded, decided, concluded —, from its
 * lines and its state. Every combination has its words (S-91): by a rule, by a rule of the session,
 * by Permitir tudo, by nobody in time, by you on the phone or on the web, with nobody asked; and the
 * outcome, with its duration and exit code, or what its absence means.
 */
export function storyOf(
  invocation: AuditInvocation,
  steps: readonly AuditInvocationStep[],
): StoryBeat[] {
  const recorded = steps.find((step) => step.step === 'recorded');
  const decided = steps.find((step) => step.step === 'allowed' || step.step === 'denied');

  return [
    recorded === undefined
      ? { key: 'audit.story.partial', params: {}, at: invocation.at }
      : { key: 'audit.story.recorded', params: {}, at: recorded.at },
    decisionBeat(invocation, decided),
    ...outcomeBeats(invocation),
  ];
}

/**
 * The paragraphs of "what this means", for someone who does not know the product, each with the
 * section of the help its "learn more" opens (S-98).
 */
export function meaningOf(
  invocation: AuditInvocation,
  steps: readonly AuditInvocationStep[],
): readonly { readonly key: string; readonly section: AuditHelpPart }[] {
  const decided = steps.find((step) => step.step === 'allowed' || step.step === 'denied');
  return [
    {
      key: MEANING_DECISION_KEYS[decisionVariant(invocation, decided)],
      section: 'decisions' as const,
    },
    { key: MEANING_OUTCOME_KEYS[invocation.outcome.state], section: 'outcomes' as const },
    ...(invocation.partial
      ? [{ key: 'audit.meaning.partial', section: 'retention' as const }]
      : []),
  ];
}

/** A duration as a person reads it: milliseconds under a second, seconds with one decimal, minutes. */
export function durationText(milliseconds: number, locale: string): string {
  if (milliseconds < 1_000) {
    return new Intl.NumberFormat(locale, { style: 'unit', unit: 'millisecond' }).format(
      milliseconds,
    );
  }
  if (milliseconds < 60_000) {
    return new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'second',
      maximumFractionDigits: 1,
    }).format(milliseconds / 1_000);
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'minute',
    maximumFractionDigits: 1,
  }).format(milliseconds / 60_000);
}
