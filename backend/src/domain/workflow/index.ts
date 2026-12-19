/** Public surface of the `workflow` domain (plan 32). */
export * from './errors';
export { DURATION_MAX_MS, parseDuration } from './value-objects/duration.value-object';
export type {
  IssuePath,
  WorkflowFindings,
  WorkflowIssue,
} from './value-objects/workflow-issue.value-object';
export {
  CONCURRENCY_MODES,
  DEFAULT_IMPORT_LIMITS,
  DEFAULT_LIMITS,
  DEFAULT_MAX_VISITS,
  resolveLimits,
  WORKFLOW_MAX_ITEMS,
} from './value-objects/workflow-limits.value-object';
export type {
  ConcurrencyMode,
  WorkflowCeilings,
  WorkflowImportLimits,
  WorkflowLimits,
} from './value-objects/workflow-limits.value-object';
export type {
  ProfileResponderSettings,
  ProfileResponders,
  FallbackRule,
  NextRule,
  RunRetention,
  StepBranch,
  StepTarget,
  WorkflowDefinition,
  WorkflowInput,
  WorkflowStep,
  WorkflowTrigger,
} from './value-objects/workflow-definition.value-object';
export { fieldNames, parsePath, valuesAt } from './services/value-path';
export {
  ANSWER_ACTIONS,
  RESPOND_WITHIN_DEFAULT_MS,
  RESPOND_WITHIN_MAX_MS,
  THEN_MODES,
  checkAnswerStep,
  respondWithinOf,
} from './services/answer-actions';
export type { AnswerReport, AnswerStepContext, AnswerWarn } from './services/answer-actions';
export { fixedAnswersFor } from './services/fixed-answers';
export type { FixedAnswerProblem, FixedAnswers } from './services/fixed-answers';
export type { PathSegment } from './services/value-path';
export {
  analyzeTemplate,
  escapeDelimiters,
  interpolate,
  interpolateWith,
  parseExpression,
  pathsRead,
  TEMPLATE_FILTERS,
  TEMPLATE_ROOTS,
  TemplateValueMissingError,
} from './services/template';
export type { TemplateExpression, TemplateFilter, TemplateProblem } from './services/template';
export {
  COMBINATORS,
  comparisonsOf,
  evaluateCondition,
  PATTERN_MAX_LENGTH,
} from './services/condition';
export type {
  Condition,
  ConditionComparison,
  ConditionNote,
  ConditionOutcome,
  PatternMatcher,
} from './services/condition';
export { buildDefinition, inputsOf, retentionOf } from './services/build-definition';
export { sessionAgent } from './services/session-agent';
export type { SessionAgent, WrittenAgent } from './services/session-agent';
export { isRunLogName, truncateLog, truncationMark } from './services/run-log';
export { assertControllable } from './services/run-control';
export type { KeptLog } from './services/run-log';
export {
  DEFAULT_RUNS_KEEP,
  leaving,
  mayLeave,
  RETENTION_NOTICE_DAYS,
  retentionNotice,
} from './services/run-retention';
export type { RetainedRun, RetentionNotice } from './services/run-retention';
export type { DefinitionContext } from './services/build-definition';
export { FlowGraph, namedTargets, targetsOf } from './services/flow-graph';
export { labelOf, listOf } from './services/batch-list';
export { DELIVERY_REMEDIATIONS, dryRun, scalarOf } from './services/dry-run';
export { dataScope, stepsBefore } from './services/data-scope';
export type { ScopeGroup, ScopeItem } from './services/data-scope';
export { overlayRun } from './services/run-overlay';
export type {
  NodeOverlay,
  NodeState,
  OverlaidGraph,
  RunOverlay,
  RunTrace,
  TraceEntry,
  TraceItem,
} from './services/run-overlay';
export type {
  DecidedBy,
  DeliveryRemediation,
  DryRunOption,
  DryRunRequest,
  DryRunResult,
  DryRunStep,
} from './services/dry-run';
export {
  CONDITION_SUMMARY_MAX,
  conditionSummary,
  projectWorkflowGraph,
} from './services/workflow-graph';
export type { NodeKindOf } from './services/workflow-graph';
export {
  END_NODE,
  FAIL_NODE,
  MISSING_NODE_PREFIX,
  RESERVED_NODE_IDS,
  TRIGGER_NODE,
} from './value-objects/workflow-graph.value-object';
export type {
  GraphEdge,
  GraphEdgeKind,
  GraphGroup,
  GraphNode,
  GraphNodeKind,
  ProjectedGraph,
} from './value-objects/workflow-graph.value-object';
export {
  insideWorkspace,
  normalizePath,
  validateSemantics,
  WHERE_SHORTCUTS,
} from './services/semantic-validation';
export type { InstallationSnapshot } from './services/semantic-validation';
export {
  CONTENT_FIELDS,
  contentRead,
  contentWithoutOptIn,
  EXTERNAL_CONTENT_READERS,
  fenceExternal,
  readsWebhookBody,
  webhookBodyWithoutOptIn,
} from './services/delivery-content';
export {
  checkWebhookStep,
  matchWebhook,
  methodOf,
  webhookStepsOf,
} from './services/webhook-actions';
export type { WebhookMatch, WebhookTarget } from './services/webhook-actions';
export { bodyYieldsJson, renderJsonBody } from './services/webhook-body';
export type { ContentRead } from './services/delivery-content';
export { checkEmailStep, isOwner, recipientOf } from './services/mail-actions';
export type { MailSnapshot } from './services/mail-actions';
export { checkAvailability } from './services/availability';
export type {
  AvailabilityFindings,
  WorkflowAvailability,
  WorkflowCatalogue,
} from './services/availability';
export { formatOf, WORKFLOW_FORMAT } from './services/format';
export type { FormatVerdict } from './services/format';
export { contentHashOf } from './services/content-hash';
export { lineDiff } from './services/text-diff';
export {
  isRunActive,
  RUN_STATUSES,
  SETTLED_RUN_STATUSES,
  STEP_STATUSES,
  WAIT_KINDS,
} from './value-objects/run-status.value-object';
export type { RunStatus, StepStatus, WaitKind } from './value-objects/run-status.value-object';
export {
  assertRunMove,
  assertStepMove,
  canMoveRun,
  IllegalTransitionError,
  RUN_TRANSITIONS,
  STEP_TRANSITIONS,
} from './services/run-state';
export { fallbackOf, nextOf } from './services/next-step';
export type { FallbackDecision, NextResolution } from './services/next-step';
export {
  closedError,
  DEFAULT_REMEDIATIONS,
  offeredRemediations,
  PLAN_32_REMEDIATIONS,
  PLAN_37_REMEDIATIONS,
  RUN_ERROR_KINDS,
  RUN_ERROR_MESSAGES,
  runError,
  runErrorOf,
} from './value-objects/run-error.value-object';
export type {
  ExceededLimit,
  Remediation,
  RemediationContext,
  RunError,
  RunDiagnosis,
  RunErrorDraft,
  RunErrorKind,
} from './value-objects/run-error.value-object';
export { addCost, reached } from './services/cost';
export {
  jsonSchemaOf,
  OUTPUT_TYPES,
  outputMismatch,
  scalarHolds,
  typeOf as outputTypeOf,
} from './services/output-schema';
export type { OutputMismatch, OutputType } from './services/output-schema';
export {
  awaitsProfile,
  HANDOFF_BOUNDS,
  HANDOFF_DIALECT,
  HANDOFF_STATUSES,
  handoffOf,
  isHandoff,
} from './value-objects/handoff.value-object';
export type {
  Handoff,
  HandoffProblem,
  HandoffQuestion,
  HandoffStatus,
} from './value-objects/handoff.value-object';
export {
  assertItemMove,
  canMoveItem,
  isItemSettled,
  ITEM_STATUSES,
  ITEM_TRANSITIONS,
} from './value-objects/work-item.value-object';
export type { ItemLabelOrigin, ItemStatus } from './value-objects/work-item.value-object';
export {
  diagnosisBefore,
  firstChildOf,
  LOOP_ACTIONS,
  loopOf,
  loopsAround,
  stepOf,
  stepPlaces,
} from './services/step-index';
export type { StepPlace } from './services/step-index';
export { failureSummary, runnerOf, SUMMARY_TAIL_LINES } from './services/failure-summary';
export { failureSignature, remainingStuck, sameFailure } from './services/no-progress';
export {
  AUTONOMY_CHOICES,
  AUTONOMY_PROFILES,
  AUTONOMY_WRITABLE,
  autonomyOf,
  decides,
  profileTable,
} from './value-objects/autonomy-profile';
export type {
  AutonomyChoice,
  AutonomyLine,
  AutonomyProfileName,
  AutonomyTable,
} from './value-objects/autonomy-profile';
export { commitTrailers, defaultBranchOf, gitPolicyOf } from './value-objects/git-policy';
export type { GitPolicy } from './value-objects/git-policy';
export { firstFolderOf, workFolderOf } from './services/work-folder';
export { dependenciesOf, dependentsOf, isReady } from './services/item-dependencies';
export type { DependencyProblem } from './services/item-dependencies';
export {
  ianaZone,
  maxFiresPerHour,
  nextFireAfter,
  parseSchedule,
  SCHEDULE_WHERE_ROOT,
  scheduleWhereProblems,
} from './services/schedule';
export type {
  NextFire,
  Schedule,
  ScheduleField,
  ScheduleProblem,
  ScheduleReading,
} from './services/schedule';
