/** Public surface of the `permission` domain. Another domain imports this file, never a deep path. */
export { PermissionRequest } from './entities/permission-request.entity';
export type {
  PermissionAnswer,
  PermissionExtension,
  PermissionDecision,
  PermissionOrigin,
  PermissionRequestOpening,
  PermissionRequestStatus,
  PermissionSettling,
  PermissionResolution,
  PermissionVia,
} from './entities/permission-request.entity';
export { PermissionRule } from './entities/permission-rule.entity';
export type {
  PermissionRuleDraft,
  PermissionRuleOrigin,
  PermissionRuleScope,
  PermissionRuleSnapshot,
  PermissionRuleStatus,
  RuleSubject,
} from './entities/permission-rule.entity';
export { projectPathReaches } from './services/project-reach';
export { classifyRisk } from './services/risk.classifier';
export { validateAnswers } from './services/question';
// The questions and the plan are what an agent asks, in the `engine` domain (plan 28, B-20); the
// permission flow carries them, and re-exports them for its callers.
export { QUESTION_LIMITS } from '@domain/engine';
export type {
  Interaction,
  PlanInteraction,
  Question,
  QuestionAnswer,
  QuestionInteraction,
  QuestionOption,
} from '@domain/engine';
export {
  HUMAN_ONLY_KINDS,
  READ_ONLY_REFUSED_KINDS,
  claimable,
  answeredByMode,
  answeredByRule,
  refusedByMode,
} from './services/mode-approval';
export {
  RULE_KINDS,
  hostOf,
  isRuleKind,
  parseRulePattern,
  patternForInvocation,
  readRulePattern,
  ruleMatches,
} from './services/rule-pattern';
export type {
  RuleKind,
  RulePattern,
  RulePatternProblem,
  RulePatternReach,
} from './services/rule-pattern';
export { answeringRule, matchingRules } from './services/rule-precedence';
export {
  RULE_REACHES,
  UNBOUNDED_COMMANDS,
  commandPrefix,
  isRuleReach,
  namesInterpreterOrLauncher,
  reachesFor,
} from './services/rule-reach';
export type { RuleReach, RuleReachKind } from './services/rule-reach';
export { ruleBreadth } from './services/rule-breadth';
export { patternCovers } from './services/rule-containment';
export type { ReachableRule } from './services/rule-containment';
export { describeReach } from './services/rule-reach-description';
export type { RuleReachDescription, RuleReachForm } from './services/rule-reach-description';
export { RULE_FINDING_KINDS, analyzeRules } from './services/rule-analysis';
export type { AnalyzableRule, RuleFinding, RuleFindingKind } from './services/rule-analysis';
export { ruleEtag } from './services/rule-etag';
export { commandsOf } from './services/shell-syntax';
export { sessionAllowFor } from './services/session-allow';
export type { RuleQuestion } from './services/rule-precedence';
export {
  PERMISSION_SCOPES,
  PERSISTED_PERMISSION_SCOPES,
  isPermissionScope,
  isPersistedPermissionScope,
} from './value-objects/permission-scope.value-object';
export type {
  PermissionScope,
  PersistedPermissionScope,
} from './value-objects/permission-scope.value-object';
export { RISK_HINTS } from './value-objects/risk-hint.value-object';
export type { RiskHint } from './value-objects/risk-hint.value-object';
export { PermissionExtensionLimitReachedError } from './errors/permission-extension-limit.error';
export { PermissionNotOwnedError } from './errors/permission-not-owned.error';
export {
  PermissionNotClaimableError,
  PermissionNotClaimedError,
} from './errors/permission-claim.errors';
export {
  CONFIDENCES,
  HAND_OVER_REASONS,
  confidenceReaches,
  sameAnswerer,
} from './value-objects/workflow-answerer.value-object';
export type {
  Confidence,
  HandOverReason,
  PermissionRecommendation,
  WorkflowAnswerer,
} from './value-objects/workflow-answerer.value-object';
export { PermissionReasonRequiredError } from './errors/permission-reason-required.error';
export { PermissionRequestExpiredError } from './errors/permission-request-expired.error';
export { PermissionRequestNotFoundError } from './errors/permission-request-not-found.error';
export { PermissionScopeUnsupportedError } from './errors/permission-scope-unsupported.error';
export { PermissionRuleTemplateUnknownError } from './errors/permission-rule-template-unknown.error';
export { PermissionRuleExpiryTooLongError } from './errors/permission-rule-expiry-too-long.error';
export { PermissionRulePatternInvalidError } from './errors/permission-rule-pattern-invalid.error';
export { PermissionRuleExpiryInvalidError } from './errors/permission-rule-expiry-invalid.error';
export { PermissionRuleNotFoundError } from './errors/permission-rule-not-found.error';
export { PermissionRuleNotOwnedError } from './errors/permission-rule-not-owned.error';
export { PermissionAnswersInvalidError } from './errors/permission-answers-invalid.error';
export type { AnswersProblem, AnswersRule } from './errors/permission-answers-invalid.error';
export { PermissionRuleToolInteractiveError } from './errors/permission-rule-tool-interactive.error';
export { PermissionRuleTooBroadError } from './errors/permission-rule-too-broad.error';
export type { PermissionRuleBreadth } from './errors/permission-rule-too-broad.error';
export { PermissionRuleStateConflictError } from './errors/permission-rule-state-conflict.error';
export type { PermissionRuleConflictStatus } from './errors/permission-rule-state-conflict.error';
export { PermissionRuleChangedError } from './errors/permission-rule-changed.error';
export { PermissionRuleIfMatchRequiredError } from './errors/permission-rule-if-match-required.error';
export { PermissionRuleRestoreWindowClosedError } from './errors/permission-rule-restore-window-closed.error';
export { PermissionRuleImportUnsupportedError } from './errors/permission-rule-import-unsupported.error';
export type { ImportUnsupportedReason } from './errors/permission-rule-import-unsupported.error';
export { PermissionRuleImportRejectedError } from './errors/permission-rule-import-rejected.error';
export type { ImportRejection } from './errors/permission-rule-import-rejected.error';
export { PermissionRuleImportTooLargeError } from './errors/permission-rule-import-too-large.error';
export type { ImportSizeReason } from './errors/permission-rule-import-too-large.error';
export { PermissionRuleImportInvalidError } from './errors/permission-rule-import-invalid.error';
export type { ImportApplyProblem } from './errors/permission-rule-import-invalid.error';
