/** Public surface of the `workflow` application layer (plan 32). */
export { PLAN_32_AVAILABILITY, WORKFLOW_AVAILABILITY } from './availability';
export { pathText, WorkflowValidator } from './validate-workflow';
export type { LocatedIssue, ReadWorkflow, WorkflowCheckResult } from './validate-workflow';
export type {
  LineSpan,
  SourcePosition,
  SourceReading,
  WorkflowSourceReader,
} from './ports/workflow-source-reader.port';
export type {
  ActionShape,
  FieldShape,
  FieldType,
  WorkflowSchema,
} from './ports/workflow-schema.port';
export type {
  GraphLayout,
  LayoutBox,
  LayoutLink,
  LayoutPoint,
  LevelLayout,
  LayoutDirection,
} from './ports/graph-layout.port';
export { actionKey, textKeyOf, WorkflowActionCatalogue } from './action-catalog';
export { WorkflowPatternCatalogue } from './workflow-patterns';
export type { WorkflowPattern } from './workflow-patterns';
export type { CatalogAction, CatalogField } from './action-catalog';
export { STARTER_SESSION, startedActions, starterOf } from './action-starters';
export { CURRENT_FORMAT, fixOf, sketchOf, starterField, stepPathOf } from './workflow-sketch';
export type { IssueFix } from './workflow-sketch';
export { GraphPlacement, gridLevel, GROUP_HEADER, GROUP_PADDING } from './graph-placement';
export type { Placement, PlacedBox } from './graph-placement';
export { DEFAULT_GRAPH_SETTINGS, WorkflowGraphs } from './workflow-graphs';
export type {
  GraphObserver,
  GraphSettings,
  GraphSource,
  PlacedNode,
  Stopwatch,
  WorkflowGraphView,
} from './workflow-graphs';
export { WorkflowDrawings } from './workflow-drawings';
export { DRY_RUN_STEP_LIMIT, dryRunRequestOf, WorkflowDryRuns } from './workflow-dry-runs';
export { WorkflowScopes } from './workflow-scopes';
export type { WorkflowScopeAnswer } from './workflow-scopes';
export {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENTS_MAX,
  ATTACHMENTS_MAX_BYTES,
  BUILDER_INTENTS,
  BUILDER_MAX_ROUNDS,
  BUILDER_OUTPUT_SCHEMA,
  BUILDER_PURPOSES,
  BuilderConversations,
  BuilderFactsReader,
  BuilderFailures,
  changedBesidesDescription,
  cutDescription,
  DESCRIPTION_MAX,
  describeCorrectionTurn,
  fencedData,
  FINDING_TEXT_MAX,
  FINDINGS_MAX,
  findingsOf,
  focusedStep,
  readAttachments,
  stepPathIn,
  withDescription,
  correctionTurn,
  endedReasonOf,
  MAX_TURNS,
  WorkflowBuilder,
  cutReply,
  FIRST_TURN_MAX,
  firstTurn,
  GUIDE_EXAMPLE,
  issuesText,
  LANGUAGE_GUIDE,
  laterTurn,
  REPLY_CUT,
  REPLY_MAX,
  templatesFor,
} from './builder';
export type {
  BuilderAttachment,
  BuilderFacts,
  BuilderFailure,
  BuilderFileReading,
  BuilderFiles,
  BuilderFinding,
  BuilderIntent,
  BuilderNote,
  BuilderObserver,
  BuilderProposal,
  BuilderPurpose,
  BuilderRequest,
  BuilderTurn,
  BuilderTurnEnd,
  BuilderWorkflows,
  Conversation,
  ConversationState,
  OpenConversation,
  TurnFailure,
  BuilderModel,
  BuilderModels,
  BuilderSessionOpening,
  BuilderSessions,
  ContextAction,
  ContextIssue,
  FactsRequest,
  OpenedBuilderSession,
  TextState,
  TurnExtras,
  WorkflowSchemaSource,
} from './builder';
export { WorkflowRunGraphs } from './workflow-run-graphs';
export type { RunGraph, RunGraphObserver } from './workflow-run-graphs';
export type { DryRunAsk, DryRunChoice } from './workflow-dry-runs';
export type { WorkflowInstallation } from './ports/workflow-installation.port';
export type { WorkflowWorkspaces } from './ports/workflow-workspaces.port';
export { outlineOf, WorkflowDefinitions } from './workflow-definitions.use-cases';
export type { WorkflowList, WorkflowOutline } from './workflow-definitions.use-cases';
export type {
  ActivationPeriod,
  ActivationRecord,
  ActiveWorkflow,
  HeldTrigger,
  NewVersion,
  RemovalOutcome,
  SaveOutcome,
  StoredVersion,
  StoredWorkflow,
  VersionOrigin,
  WorkflowListing,
  WorkflowRepository,
} from './ports/workflow.repository';
export type {
  NewRun,
  RunDecisionLink,
  RunGitState,
  RunListQuery,
  RunPage,
  RunRemediationRecord,
  RunItemRecord,
  RunStepRecord,
  RunTransition,
  RunWait,
  StoredRun,
  StoredRunHead,
  RunImportOrigin,
  TriggerKey,
  WorkflowRunRepository,
} from './ports/workflow-run.repository';
export {
  WORKFLOW_REPOSITORY,
  WORKFLOW_RUN_REPOSITORY,
  WORKFLOW_SESSIONS,
  DECISION_DESK,
  WORKFLOW_EXCHANGE_CODEC,
  RUN_CONVERSATIONS,
} from './tokens';
export { effectiveLimits, RATE_RETRY_SECONDS, WorkflowAdmission } from './admission';
export type { AdmissionOutcome, DiscardReason, HeldQueueSettings, ManualRun } from './admission';
export { Activations, DEFAULT_DEBOUNCE_MS, FolderTriggers, MAX_CHANGES } from './folder-triggers';
export { HeldTriggers } from './held-triggers';
export { TriggerIndex } from './trigger-index';
export type { IndexedWorkflow } from './trigger-index';
export { triggerFactOf } from './trigger-fact';
export type { TriggerFact } from './trigger-fact';
export { triggerMatches } from './trigger-matching';
export type { TriggerMatch } from './trigger-matching';
export { WorkflowTriggers } from './workflow-triggers';
export type { TriggerOutcome } from './workflow-triggers';
export { checkedInputs, WorkflowManualRuns } from './workflow-runs.use-cases';
export type { ManualRunStarted } from './workflow-runs.use-cases';
export type {
  AdmissionObserver,
  DefinitionChange,
  WorkflowActivations,
  WorkflowChanges,
  WorkflowNotices,
} from './ports/workflow-activations.port';
export { DEFINITION_CHANGES } from './ports/workflow-activations.port';
export type { FolderChange, FolderWatch, FolderWatcher } from './ports/folder-watcher.port';
export { WorkflowActionRegistry, RunLimitReachedError } from './ports/workflow-action.port';
export type {
  ActionContext,
  ActionHandler,
  PendingInteraction,
  ActionOutcome,
  StepSession,
  WaitFact,
} from './ports/workflow-action.port';
export { RUN_NOTICE_KINDS } from './ports/run-engine.port';
export type {
  RunEvents,
  RunNotice,
  RunNoticeKind,
  RunSessions,
  RunTouched,
  WorkflowTrail,
  WorkflowTrailEntry,
  WorkflowTrailKind,
} from './ports/run-engine.port';
export { WorkflowRunExecutor } from './run-executor';
export { WorkflowRunRemediations } from './run-remediations';
export type { RemediationOutcome, RemediationRequest } from './run-remediations';
export { WorkflowBootRecovery } from './boot-recovery';
export type { RecoveryReport } from './boot-recovery';
export { WorkflowRunWatchers } from './run-watchers';
export type { RunWatch } from './run-watchers';
export { entryAt, holdOf, positionIn, positionOf, scopeOf, withHold } from './run-scope';
export type { RunHold, RunPosition } from './run-scope';
export {
  PERMISSION_PROFILES,
  WorkflowSessionGoneError,
  WorkflowSessionNoCapacityError,
} from './ports/workflow-sessions.port';
export type {
  OpenedWorkflowSession,
  PermissionProfile,
  WorkflowAllowItem,
  WorkflowSessionOpening,
  WorkflowSessions,
} from './ports/workflow-sessions.port';
export {
  NOTIFY_CHANNELS,
  NOTIFY_MESSAGE_MAX,
  NOTIFY_SEVERITIES,
} from './ports/workflow-notifier.port';
export type {
  NotifyChannel,
  NotifySeverity,
  WorkflowMessage,
  WorkflowNotifier,
} from './ports/workflow-notifier.port';
export { WORKFLOW_DECISION_SOURCE } from './ports/decision-desk.port';
export type {
  DecisionDesk,
  RunDecisionFact,
  WorkflowDecisionRequest,
} from './ports/decision-desk.port';
export {
  SessionControlAction,
  SessionPromptAction,
  SessionStartAction,
} from './actions/session-actions';
export {
  CONDITION_LOOK_MS,
  DecisionRequestAction,
  NotifyAction,
  WaitAction,
  WorkflowRunAction,
} from './actions/flow-actions';
export { ForeachAction, labelOf, RepeatAction } from './actions/loop-actions';
export { RUN_CONTROLS, WorkflowRunControls } from './run-controls';
export type { ControlCaller, ControlOutcome, LimitChanges, RunControl } from './run-controls';
export { WorkflowRunReads } from './workflow-run-reads';
export type { RunRecord } from './run-record';
export {
  entrySession,
  MissingFieldError,
  rawText,
  recordField,
  requiredRaw,
  requiredText,
  promptText,
  runSession,
  textField,
} from './actions/action-fields';
export {
  toRunError,
  toRunItem,
  toRunRecord,
  toRunRemediation,
  toRunStep,
  toRunSummary,
} from './run-record';
export type { WorkflowExchangeCodec } from './ports/workflow-exchange.port';
export { fileNameOf, WorkflowExchange } from './workflow-exchange.use-cases';
export type {
  ExportedFile,
  ImportOutcome,
  ImportPreview,
  ImportSource,
  ImportTargets,
  RefusedImport,
} from './workflow-exchange.use-cases';
export type {
  ArchiveEntry,
  ArchiveLimits,
  WorkflowArchives,
  WorkflowFiles,
  WorkflowFileToWrite,
  WorkflowFileWritten,
} from './ports/workflow-files.port';
export type {
  ArchiveFile,
  ExportTarget,
  OpenRunSnapshot,
  RunArchiveWriter,
  RunDocumentText,
  RunExportHead,
  RunExportLimits,
  RunLogEntry,
  RunReportRenderer,
  RunSnapshot,
  RunSnapshots,
  RunVersionText,
} from './ports/run-exchange.port';
export { RUN_EXPORT_FORMATS, RunExport } from './run-export';
export type { RunExported, RunExportFormat } from './run-export';
export { runFileBase, runHeader, safeFileBase, uniqueNames } from './run-header';
export {
  escapeMarkdown,
  fenced,
  MarkdownRunReport,
  REPORT_TIMELINE_LIMIT,
} from './run-report.renderer';
export { RUN_HEADER_KEYS, RUN_REPORT_KEYS } from './run-document-keys';
export { RunRetentionSweep } from './run-retention';
export type { RetentionGroup, RetentionPass, RunRetentionStore } from './run-retention';
export type {
  ImportArchive,
  ImportedLog,
  ImportedRunDraft,
  ImportSaved,
  PackageFiles,
  ReadPackage,
  RunArchiveReader,
  RunConversations,
  RunImportLimits,
  RunImportNotices,
  RunImportStore,
  RunRecordSchema,
  RunSchemaIssue,
} from './ports/run-import.port';
export { coherenceIssues, recordHashOf, RunImport } from './run-import';
export type { RefusedRunImport, RunImportResult, RunImportUpload } from './run-import';
export {
  currentItemOf,
  handoffIn,
  handoffsOf,
  itemAt,
  itemOnStart,
  itemText,
  lastWorkspace,
  loopEntryOf,
  loopScope,
  movedItem,
  newItem,
} from './run-items';
export { LoopFlow, maxIterationsOf, onItemFailureOf, withItem } from './run-loop-flow';
export type { LoopHost } from './run-loop-flow';
export type { LoopEntry, NewItem } from './ports/workflow-action.port';
export { GIT_PORT } from './ports/git.port';
export type { GitDiff, GitPort, GitStatus, RevertOutcome } from './ports/git.port';
export { COMMAND_RUNNER } from './ports/command-runner.port';
export type { CommandRequest, CommandResult, CommandRunner } from './ports/command-runner.port';
export { COMMAND_RULES } from './ports/command-rules.port';
export type {
  CommandGrant,
  CommandRules,
  CommandVerdict,
  RuleGrant,
} from './ports/command-rules.port';
export { RunCommands } from './run-commands';
export type { CommandWake } from './run-commands';
export { AUTHORIZE_KEYS, checkLogName, VerifyAction } from './actions/verify-action';
export type { VerifySettings } from './actions/verify-action';
// Plan 35 — a workflow answers a question or a plan of a session.
export { AnswerClaims, AnswerConflicts, CLAIMED_FACTS, answerStepOf } from './answer-claims';
export type { AnswerClaim, ClaimObserver, ClaimingWorkflow } from './answer-claims';
export {
  PlanDecideAction,
  QuestionAnswerAction,
  answererOf,
  outcomeOfAnswer,
  requestIdOf,
  valueFrom,
} from './actions/answer-actions';
export { QUESTION_ANSWERS } from './ports/question-answers.port';
export { Responders } from './responders';
export { NoteArchitect, noteDialect, notePrompt } from './actions/note-architect';
export type { Consulting, NoteConsultant } from './ports/note-consultant.port';
export { PROFILE_ROLES, ProfileAnswers, REVIEW_CEILINGS, batchSessions } from './profile-answers';
export type {
  ProfileClaim,
  ProfileDefinitions,
  ProfileObserver,
  ProfileRequest,
} from './profile-answers';
export type { ResponderConversation } from './responders';
export { RESPONDER_RETRY_MS, ResponderAction } from './actions/responder-action';
export {
  CUT_MARK,
  PLAN_PROMPT_MAX,
  answerDialect,
  questionResponderPrompt,
  planText,
  questionsOf,
  reviewDialect,
  planReviewerPrompt,
} from './actions/responder-prompt';
export type { ResponderContext, ResponderQuestion } from './actions/responder-prompt';
export type {
  ClaimState,
  HandOverWhy,
  QuestionAnswerCommand,
  RunAnswerer,
  RunRecommendation,
  QuestionAnswerResult,
  QuestionAnswers,
} from './ports/question-answers.port';
export type { RunLog } from './ports/workflow-action.port';
export { VerificationRelease } from './verification-release';
export { ESCALATION_KEYS, remediationKey, RunEscalations } from './run-escalations';
export { PROFILE_FROM, RunAutonomy } from './run-autonomy';
export { RunParking } from './run-parking';
export { answerPrompt, PARKED_KEYS, parkedQuestions } from './actions/parking';
export type { Parked } from './actions/parking';
export type { ProfileRemedy, RunProfile } from './run-executor';
export {
  WORK_REMEDIATIONS,
  WORKFLOW_REMEDIATIONS,
  WorkRemediations,
} from './run-work-remediations';
export type {
  WorkChange,
  WorkRemediationRequest,
  WorkRemediationTools,
} from './run-work-remediations';
export { DIAGNOSIS_DIALECT, DiagnoseAction } from './actions/diagnose-action';
export {
  PREFLIGHT_KEYS,
  PreflightAction,
  preflightOptionKey,
  REVIEW_DIALECT,
} from './actions/preflight-action';
export { ITEM_CONTROLS, WorkflowItemControls } from './run-item-controls';
export type { ItemControl, ItemControlOptions } from './run-item-controls';
export { RunGit } from './run-git';
export { WorkflowRunEvidence } from './run-evidence';
export type { RunDiffText, RunLogText } from './run-evidence';
export type { GitChoices, RunCommit } from './run-git';
export { WorkflowTemplates } from './templates/workflow-templates';
export type { TemplateRunRequest, TemplateView } from './templates/workflow-templates';
export { TEMPLATE_IDS, WORKFLOW_TEMPLATES } from './templates/templates';
export type {
  TemplateId,
  TemplateInput,
  TemplateParams,
  WorkflowTemplate,
} from './templates/templates';
// Plan 37, F1 — the owner's own mail, and the deliveries it shares with the webhook of F2.
export { EmailSendAction } from './actions/email-send-action';
export type { EmailSendTools } from './actions/email-send-action';
export { DeliveryLedger } from './delivery-ledger';
export type {
  DeliveryAttempt,
  DeliveryAttemptResult,
  DeliveryLedgerTools,
  DeliveryOutcome,
} from './delivery-ledger';
export { RunMarkdown } from './run-markdown';
export { WORKFLOW_DELIVERIES } from './ports/workflow-deliveries.port';
export type {
  DeliveryAnswer,
  DeliveryChannel,
  DeliveryEnd,
  DeliveryKey,
  DeliveryStatus,
  NewDelivery,
  StoredDelivery,
  WorkflowDeliveries,
} from './ports/workflow-deliveries.port';
export type { WorkflowMail, WorkflowMailMessage } from './ports/workflow-mail.port';

// Plan 37, F2 — the webhooks of the allowlist, and the call of `webhook.call`.
export { WebhookCallAction, attemptOf } from './actions/webhook-call-action';
export type { WebhookCallTools } from './actions/webhook-call-action';
export { ListWebhooksUseCase } from './list-webhooks.use-case';
export type { WebhookView } from './list-webhooks.use-case';
export { WEBHOOK_ALLOWLIST_SOURCE, webhooksOf } from './ports/webhook-allowlist.port';
export type {
  WebhookAllowlistSource,
  WebhookEntry,
  WebhookHeaderValue,
} from './ports/webhook-allowlist.port';
export { WEBHOOK_CALLER } from './ports/webhook-caller.port';
export type {
  WebhookCaller,
  WebhookFailure,
  WebhookRequest,
  WebhookResult,
} from './ports/webhook-caller.port';
// Plan 37, F3: the schedule of a workflow — its row, the activation that writes it, the job's pass.
export { MAX_SCHEDULE_MISSES, WORKFLOW_SCHEDULES } from './ports/workflow-schedules.port';
export type {
  NewSchedule,
  ScheduleMiss,
  ScheduleMissReason,
  ScheduleMissView,
  ScheduleMove,
  ScheduleView,
  StoredSchedule,
  WorkflowSchedules,
} from './ports/workflow-schedules.port';
export type { ScheduleNotices } from './ports/workflow-activations.port';
export { ScheduleTriggers, scheduleViewOf, WorkflowScheduleReads } from './schedule-triggers';
export type { ScheduleCalendar } from './schedule-triggers';
export {
  dueTimes,
  MAX_DUE_TIMES,
  ScheduleFiring,
  scheduleEventId,
  stallLimitMs,
} from './schedule-firing';
export type { DueTimes, PassOutcome, PassReport, ScheduleFiringPorts } from './schedule-firing';
export { divergenceOf, freeName, TEST_CASES_LIMIT, WorkflowTestCases } from './workflow-test-cases';
export type { TestCaseDivergence, TestCaseResult } from './workflow-test-cases';
export { WORKFLOW_TEST_CASES } from './ports/workflow-test-cases.port';
export type {
  StoredTestCase,
  TestCaseFields,
  TestCaseWrite,
  WorkflowTestCaseStore,
} from './ports/workflow-test-cases.port';
export type { TakenTestCases, TestCaseBlock } from './ports/test-case-block.port';
export { practiceWarnings } from './practice-warnings';
export type { PracticeIssue } from './practice-warnings';
export { previousOf, WorkflowActivationHistory } from './workflow-activations';
export type { ActivationHistory } from './workflow-activations';
export { WorkflowStepStats } from './workflow-step-stats';
export type { AgentStat, StepStat, StepStats, StepStatsAsk } from './workflow-step-stats';
export { WORKFLOW_STEP_STATS } from './ports/workflow-step-stats.port';
export type {
  StepNumbers,
  StepStatsQuery,
  StepStatsRow,
  StepStatsRows,
  WorkflowStepStatsSource,
} from './ports/workflow-step-stats.port';
