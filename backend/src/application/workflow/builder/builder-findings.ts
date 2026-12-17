import { isRecord } from '@domain/shared';
import { stepPathIn } from './builder-steps';

/** The most findings a review keeps, and the longest one (plan 41, D-02). */
export const FINDINGS_MAX = 20;
export const FINDING_TEXT_MAX = 500;

/** How serious a finding is. */
export const FINDING_SEVERITIES = ['high', 'medium', 'low'] as const;
export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

/** One risk a review found: how serious, in which step — `null` for the whole workflow —, and what. */
export interface BuilderFinding {
  readonly severity: FindingSeverity;
  readonly step: string | null;
  readonly text: string;
}

/** What a review answered, read: the findings kept, and how many it had. */
export interface FindingsReading {
  readonly findings: readonly BuilderFinding[];
  readonly answered: number;
}

function severityOf(value: unknown): FindingSeverity {
  return FINDING_SEVERITIES.find((severity) => severity === value) ?? 'low';
}

/**
 * The findings of an answer (plan 41, B-05): the first {@link FINDINGS_MAX}, each text within its
 * ceiling. A finding in a step the text does not have is kept without it, the name the model said in
 * the text — it may have got only the name wrong (S-25). What is not a finding is left out.
 *
 * @param raw the structure of the text that was reviewed
 */
export function findingsOf(
  answered: unknown,
  raw: Readonly<Record<string, unknown>> | null,
): FindingsReading {
  const listed = (Array.isArray(answered) ? (answered as unknown[]) : []).filter(
    (entry): entry is Record<string, unknown> =>
      isRecord(entry) && typeof entry['text'] === 'string' && entry['text'].trim() !== '',
  );
  return {
    answered: listed.length,
    findings: listed.slice(0, FINDINGS_MAX).map((entry) => {
      const text = (entry['text'] as string).trim().slice(0, FINDING_TEXT_MAX);
      const severity = severityOf(entry['severity']);
      const named =
        typeof entry['step'] === 'string' && entry['step'] !== '' ? entry['step'] : null;
      return named === null || raw === null || stepPathIn(raw, named) !== null
        ? { severity, step: named, text }
        : { severity, step: null, text: `${named.slice(0, 128)}: ${text}` };
    }),
  };
}
