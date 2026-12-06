import type { TFunction } from 'i18next';

import type { HelpExtra } from '@/shared/components/HelpPanel';

/** The anchors of the parts of the trail's help — what a "learn more" opens (S-98). */
export const AUDIT_HELP = {
  glossary: 'audit-glossary',
  recordedFirst: 'audit-recorded-first',
  decisions: 'audit-decisions',
  outcomes: 'audit-outcomes',
  retention: 'audit-retention',
  answerer: 'audit-answerer',
  sorting: 'audit-sorting',
  facts: 'audit-facts',
  diff: 'audit-diff',
  rules: 'audit-rules',
  exporting: 'audit-exporting',
} as const;

/** Each part: its anchor, its heading's key and its body's key — literals, for the orphan check. */
const PARTS: readonly (readonly [string, string, string])[] = [
  [AUDIT_HELP.glossary, 'audit.help.glossaryHeading', 'audit.help.glossaryBody'],
  [AUDIT_HELP.recordedFirst, 'audit.help.recordedFirstHeading', 'audit.help.recordedFirstBody'],
  [AUDIT_HELP.decisions, 'audit.help.decisionsHeading', 'audit.help.decisionsBody'],
  [AUDIT_HELP.outcomes, 'audit.help.outcomesHeading', 'audit.help.outcomesBody'],
  [AUDIT_HELP.retention, 'audit.help.retentionHeading', 'audit.help.retentionBody'],
  [AUDIT_HELP.answerer, 'audit.help.answererHeading', 'audit.help.answererBody'],
  [AUDIT_HELP.sorting, 'audit.help.sortingHeading', 'audit.help.sortingBody'],
  [AUDIT_HELP.facts, 'audit.help.factsHeading', 'audit.help.factsBody'],
  [AUDIT_HELP.diff, 'audit.help.diffHeading', 'audit.help.diffBody'],
  [AUDIT_HELP.rules, 'audit.help.rulesHeading', 'audit.help.rulesBody'],
  [AUDIT_HELP.exporting, 'audit.help.exportingHeading', 'audit.help.exportingBody'],
];

/**
 * The parts of the trail's help beyond the three every screen has (plan 14, B-25, S-109): the words,
 * why the record comes before the decision, the decisions and the outcomes, the retention, what is
 * kept of who answered, and why a sorted list is a snapshot.
 */
export function auditScreenHelp(t: TFunction): HelpExtra[] {
  return PARTS.map(([id, heading, body]) => ({ id, heading: t(heading), body: t(body) }));
}

/** A part of the trail's help, by its name — what a meaning points at. */
export type AuditHelpPart = keyof typeof AUDIT_HELP;
