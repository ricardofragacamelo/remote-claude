/**
 * Every key of the trail's screen that a value chooses — written as literals, so the orphan check of
 * `i18n:check` sees each one in use (docs/architecture/shared/02-i18n.md).
 */

export const DECISION_CHIP_KEYS = {
  notAsked: 'audit.chipDecision.notAsked',
  awaiting: 'audit.chipDecision.awaiting',
  allowedByYou: 'audit.chipDecision.allowedByYou',
  allowedByRule: 'audit.chipDecision.allowedByRule',
  allowedAuto: 'audit.chipDecision.allowedAuto',
  denied: 'audit.chipDecision.denied',
  unanswered: 'audit.chipDecision.unanswered',
} as const;

export const OUTCOME_CHIP_KEYS = {
  succeeded: 'audit.chipOutcome.succeeded',
  failed: 'audit.chipOutcome.failed',
  interrupted: 'audit.chipOutcome.interrupted',
  refused: 'audit.chipOutcome.refused',
  notRun: 'audit.chipOutcome.notRun',
  pending: 'audit.chipOutcome.pending',
  running: 'audit.chipOutcome.running',
  notConcluded: 'audit.chipOutcome.notConcluded',
  notRecorded: 'audit.chipOutcome.notRecorded',
} as const;

export const DECISION_FILTER_KEYS = {
  notAsked: 'audit.filterDecision.notAsked',
  allowed: 'audit.filterDecision.allowed',
  denied: 'audit.filterDecision.denied',
} as const;

export const OUTCOME_FILTER_KEYS = {
  succeeded: 'audit.filterOutcome.succeeded',
  failed: 'audit.filterOutcome.failed',
  interrupted: 'audit.filterOutcome.interrupted',
  refused: 'audit.filterOutcome.refused',
  none: 'audit.filterOutcome.none',
} as const;

export const PERIOD_KEYS = {
  hour: 'audit.period.hour',
  today: 'audit.period.today',
  '7d': 'audit.period.days7',
  '30d': 'audit.period.days30',
  custom: 'audit.period.custom',
} as const;

export const GROUP_KEYS = {
  none: 'audit.group.none',
  session: 'audit.group.session',
  turn: 'audit.group.turn',
  folder: 'audit.group.folder',
  kind: 'audit.group.kind',
} as const;

export const SORT_KEYS = {
  'moment:desc': 'audit.sort.momentDesc',
  'moment:asc': 'audit.sort.momentAsc',
  'duration:desc': 'audit.sort.durationDesc',
  'duration:asc': 'audit.sort.durationAsc',
  'kind:desc': 'audit.sort.kindDesc',
  'kind:asc': 'audit.sort.kindAsc',
  'folder:desc': 'audit.sort.folderDesc',
  'folder:asc': 'audit.sort.folderAsc',
} as const;

export const FILTER_FIELD_KEYS = {
  q: 'audit.filterField.q',
  session: 'audit.filterField.session',
  folder: 'audit.filterField.folder',
  kind: 'audit.filterField.kind',
  tool: 'audit.filterField.tool',
  rule: 'audit.filterField.rule',
  decision: 'audit.filterField.decision',
  outcome: 'audit.filterField.outcome',
  preset: 'audit.filterField.preset',
  from: 'audit.filterField.from',
  to: 'audit.filterField.to',
  types: 'audit.filterField.types',
} as const;

export const STORY_DECISION_KEYS = {
  notAsked: 'audit.storyDecision.notAsked',
  awaiting: 'audit.storyDecision.awaiting',
  byRuleAllowed: 'audit.storyDecision.byRuleAllowed',
  byRuleDenied: 'audit.storyDecision.byRuleDenied',
  bySessionRuleAllowed: 'audit.storyDecision.bySessionRuleAllowed',
  bySessionRuleDenied: 'audit.storyDecision.bySessionRuleDenied',
  byModeAllowed: 'audit.storyDecision.byModeAllowed',
  byModeDenied: 'audit.storyDecision.byModeDenied',
  nobodyInTimeAllowed: 'audit.storyDecision.nobodyInTimeAllowed',
  nobodyInTimeDenied: 'audit.storyDecision.nobodyInTimeDenied',
  byYouPhoneAllowed: 'audit.storyDecision.byYouPhoneAllowed',
  byYouPhoneDenied: 'audit.storyDecision.byYouPhoneDenied',
  byYouPhoneUnnamedAllowed: 'audit.storyDecision.byYouPhoneUnnamedAllowed',
  byYouPhoneUnnamedDenied: 'audit.storyDecision.byYouPhoneUnnamedDenied',
  byYouWebAllowed: 'audit.storyDecision.byYouWebAllowed',
  byYouWebDenied: 'audit.storyDecision.byYouWebDenied',
  unknownAllowed: 'audit.storyDecision.unknownAllowed',
  unknownDenied: 'audit.storyDecision.unknownDenied',
} as const;

export const STORY_OUTCOME_KEYS = {
  succeeded: 'audit.storyOutcome.succeeded',
  succeededTimed: 'audit.storyOutcome.succeededTimed',
  failed: 'audit.storyOutcome.failed',
  failedTimed: 'audit.storyOutcome.failedTimed',
  interrupted: 'audit.storyOutcome.interrupted',
  interruptedTimed: 'audit.storyOutcome.interruptedTimed',
  refused: 'audit.storyOutcome.refused',
  refusedTimed: 'audit.storyOutcome.refused',
  notRun: 'audit.storyOutcome.notRun',
  notRunTimed: 'audit.storyOutcome.notRun',
  pending: 'audit.storyOutcome.pending',
  pendingTimed: 'audit.storyOutcome.pending',
  running: 'audit.storyOutcome.running',
  runningTimed: 'audit.storyOutcome.running',
  notConcluded: 'audit.storyOutcome.notConcluded',
  notConcludedTimed: 'audit.storyOutcome.notConcluded',
  notRecorded: 'audit.storyOutcome.notRecorded',
  notRecordedTimed: 'audit.storyOutcome.notRecorded',
} as const;

export const MEANING_DECISION_KEYS = {
  byRule: 'audit.meaningDecision.byRule',
  bySessionRule: 'audit.meaningDecision.bySessionRule',
  byMode: 'audit.meaningDecision.byMode',
  nobodyInTime: 'audit.meaningDecision.nobodyInTime',
  byYouPhone: 'audit.meaningDecision.byYouPhone',
  byYouWeb: 'audit.meaningDecision.byYouWeb',
  unknown: 'audit.meaningDecision.unknown',
  notAsked: 'audit.meaningDecision.notAsked',
  awaiting: 'audit.meaningDecision.awaiting',
} as const;

export const MEANING_OUTCOME_KEYS = {
  succeeded: 'audit.meaningOutcome.succeeded',
  failed: 'audit.meaningOutcome.failed',
  interrupted: 'audit.meaningOutcome.interrupted',
  refused: 'audit.meaningOutcome.refused',
  notRun: 'audit.meaningOutcome.notRun',
  pending: 'audit.meaningOutcome.pending',
  running: 'audit.meaningOutcome.running',
  notConcluded: 'audit.meaningOutcome.notConcluded',
  notRecorded: 'audit.meaningOutcome.notRecorded',
} as const;
