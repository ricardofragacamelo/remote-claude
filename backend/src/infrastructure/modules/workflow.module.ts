import { WORKFLOW_MAX_ITEMS } from '@domain/workflow';
import { homedir } from 'node:os';

import { Module } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  AnswerClaims,
  AnswerConflicts,
  NoteArchitect,
  ProfileAnswers,
  Responders,
  ResponderAction,
  PlanDecideAction,
  QUESTION_ANSWERS,
  QuestionAnswerAction,
  Activations,
  FolderTriggers,
  ScheduleFiring,
  ScheduleTriggers,
  WORKFLOW_SCHEDULES,
  WorkflowScheduleReads,
  WorkflowActionRegistry,
  WorkflowBootRecovery,
  WorkflowRunExecutor,
  WorkflowRunControls,
  WorkflowRunRemediations,
  WorkflowRunWatchers,
  HeldTriggers,
  WORKFLOW_AVAILABILITY,
  TriggerIndex,
  WORKFLOW_REPOSITORY,
  WORKFLOW_RUN_REPOSITORY,
  WorkflowAdmission,
  WorkflowActionCatalogue,
  WorkflowPatternCatalogue,
  DEFAULT_GRAPH_SETTINGS,
  WorkflowDefinitions,
  BuilderConversations,
  BuilderFactsReader,
  BuilderFailures,
  WorkflowBuilder,
  WorkflowDrawings,
  WorkflowDryRuns,
  WorkflowScopes,
  WorkflowTestCases,
  WORKFLOW_TEST_CASES,
  WorkflowStepStats,
  WORKFLOW_STEP_STATS,
  WorkflowActivationHistory,
  WorkflowRunGraphs,
  WorkflowGraphs,
  WorkflowManualRuns,
  WorkflowTriggers,
  WorkflowValidator,
  WORKFLOW_SESSIONS,
  DECISION_DESK,
  WorkflowRunReads,
  MarkdownRunReport,
  RunExport,
  RunRetentionSweep,
  RunImport,
  RUN_CONVERSATIONS,
  WorkflowExchange,
  COMMAND_RULES,
  DiagnoseAction,
  ForeachAction,
  RepeatAction,
  RunCommands,
  PreflightAction,
  RunAutonomy,
  WorkflowTemplates,
  RunParking,
  RunGit,
  GIT_PORT,
  RunEscalations,
  VerificationRelease,
  WorkRemediations,
  WorkflowItemControls,
  WorkflowRunEvidence,
  WORKFLOW_REMEDIATIONS,
  VerifyAction,
  SessionStartAction,
  SessionPromptAction,
  SessionControlAction,
  DecisionRequestAction,
  WaitAction,
  WorkflowRunAction,
  DeliveryLedger,
  EmailSendAction,
  RunMarkdown,
  WORKFLOW_DELIVERIES,
  ListWebhooksUseCase,
  WebhookCallAction,
  WEBHOOK_ALLOWLIST_SOURCE,
  WEBHOOK_CALLER,
} from '@application/workflow';
import type {
  DecisionDesk,
  WorkflowDeliveries,
  WorkflowMail,
  WebhookAllowlistSource,
  WebhookCaller,
  GitPort,
  RunSnapshots,
  WorkflowSessions,
  RunEvents,
  WorkflowInstallation,
  WorkflowRepository,
  WorkflowRunRepository,
  WorkflowSchedules,
  WorkflowTrail,
} from '@application/workflow';
import {
  CloseSessionUseCase,
  EngineRegistry,
  InterruptSessionUseCase,
  PromptSessionUseCase,
  SessionRegistry,
  SetSessionPermissionModeUseCase,
  StartSessionUseCase,
} from '@application/session';
import {
  CloseDecisionUseCase,
  OpenDecisionUseCase,
  ReadDecisionsUseCase,
} from '@application/decision';
import {
  AnswerAsWorkflowUseCase,
  EvaluatePermissionUseCase,
  GrantPermissionRuleUseCase,
  GrantSessionRuleUseCase,
  HandOverToHumanUseCase,
  PermissionRegistry,
  PermissionSettlement,
  PERMISSION_REQUEST_REPOSITORY,
  QUESTION_RESPONDER,
  RevokePermissionRulesUseCase,
} from '@application/permission';
import type {
  CommandRules,
  WorkflowStepStatsSource,
  WorkflowTestCaseStore,
} from '@application/workflow';
import {
  commandEnvironment,
  ShellCommandRunner,
} from '@adapter/outbound/process/shell-command.runner';
import { PermissionModuleCommandRules } from '@adapter/outbound/workflow/permission-module.command-rules';
import { WorkflowVerificationListener } from '@adapter/outbound/workflow/workflow-verification.listener';
import { CreateEntryUseCase, ReadFileUseCase, SaveFileUseCase } from '@application/files';
import { CLOCK, ID_GENERATOR, SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import { ResolveWorkspaceUseCase } from '@application/workspace';
import type { Clock, IdGenerator } from '@domain/shared';
import { WorkflowController } from '@adapter/inbound/http/workflow/workflow.controller';
import { WorkflowActionController } from '@adapter/inbound/http/workflow/workflow-action.controller';
import { WorkflowPatternController } from '@adapter/inbound/http/workflow/workflow-pattern.controller';
import { DagreGraphLayout } from '@adapter/outbound/workflow/dagre-graph-layout';
import { WorkflowTemplateController } from '@adapter/inbound/http/workflow/workflow-template.controller';
import { WorkflowRunController } from '@adapter/inbound/http/workflow/workflow-run.controller';
import { DrizzleWorkflowRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow.repository';
import { DrizzleWorkflowRunRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow-run.repository';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { ChokidarWorkflowFolderWatcher } from '@adapter/outbound/workflow/chokidar-folder.watcher';
import { EngineRegistryWorkflowInstallation } from '@adapter/outbound/workflow/engine-registry.workflow-installation';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { PermissionQuestionAnswers } from '@adapter/outbound/workflow/permission-question-answers';
import { SessionModeSetterAdapter } from '@adapter/outbound/workflow/session-mode-setter';
import { WorkflowQuestionResponder } from '@adapter/outbound/workflow/workflow-question-responder';
import { InterruptResponderOnHandOver } from '@adapter/outbound/workflow/responder-deadline.listener';
import type { PermissionRequestRepository, QuestionResponders } from '@application/permission';
import type { QuestionAnswers } from '@application/workflow';
import { DecisionModuleDecisionDesk } from '@adapter/outbound/workflow/decision-module.decision-desk';
import { YamlRunCodec } from '@adapter/outbound/workflow/yaml-run.codec';
import { YazlRunArchiveWriter } from '@adapter/outbound/workflow/yazl.run-archive-writer';
import { YauzlRunArchiveReader } from '@adapter/outbound/workflow/yauzl.run-archive-reader';
import { AjvRunSchema } from '@adapter/outbound/workflow/ajv-run.schema';
import { TranscriptRegistryRunConversations } from '@adapter/outbound/workflow/transcript-registry.run-conversations';
import { DrizzleRunImportStore } from '@adapter/outbound/persistence/workflow/drizzle-run-import.store';
import { DrizzleRunRetentionStore } from '@adapter/outbound/persistence/workflow/drizzle-run-retention.store';
import { DrizzleRunSnapshots } from '@adapter/outbound/persistence/workflow/drizzle-run-snapshots';
import { WorkflowRunExchangeController } from '@adapter/inbound/http/workflow/workflow-run-exchange.controller';
import { DocumentTranslator } from '@shared/i18n/document-translator';
import { WorkflowRunRetentionJob } from '../jobs/workflow-run-retention.job';
import { FilesModuleBuilderFiles } from '@adapter/outbound/workflow/files-module.builder-files';
import { FilesModuleWorkflowFiles } from '@adapter/outbound/workflow/files-module.workflow-files';
import { ZipWorkflowArchives } from '@adapter/outbound/workflow/zip.workflow-archives';
import {
  WORKFLOW_IMPORT_LIMITS,
  WorkflowExchangeController,
} from '@adapter/inbound/http/workflow/workflow-exchange.controller';
import { SessionModuleWorkflowSessions } from '@adapter/outbound/workflow/session-module.workflow-sessions';
import { SessionModuleBuilderSessions } from '@adapter/outbound/workflow/session-module.builder-sessions';
import { AgentSettingsBuilderModels } from '@adapter/outbound/workflow/agent-settings.builder-models';
import {
  LoggingBuilderObserver,
  WorkflowBuilderListeners,
} from '@adapter/outbound/workflow/workflow-builder.listeners';
import { WorkflowBuilderController } from '@adapter/inbound/http/workflow-builder/workflow-builder.controller';
import { ReadModelsUseCase } from '@application/agent-settings';
import {
  AuditWorkflowTrail,
  BusRunEvents,
  RegistryRunSessions,
} from '@adapter/outbound/workflow/run-engine.adapters';
import { WorkflowRunListeners } from '@adapter/outbound/workflow/workflow-run.listeners';
import {
  BusWorkflowNotices,
  LoggingAdmissionObserver,
  LoggingGraphObserver,
} from '@adapter/outbound/workflow/workflow-observers';
import { WorkflowTriggerListeners } from '@adapter/outbound/workflow/workflow-trigger.listeners';
import { WorkspaceModuleWorkflowWorkspaces } from '@adapter/outbound/workflow/workspace-module.workflow-workspaces';
import { ProcessGit } from '@adapter/outbound/git/process-git.adapter';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';
import { YamlTestCaseBlock } from '@adapter/outbound/workflow/yaml-test-case.block';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import {
  WorkflowRunsBoot,
  WorkflowTriggerSweepJob,
  WorkflowTriggersBoot,
} from '../jobs/workflow-jobs';
import { WorkflowScheduleJob } from '../jobs/workflow-schedule.job';
import { DrizzleWorkflowSchedules } from '@adapter/outbound/persistence/workflow/drizzle-workflow-schedules';
import { DrizzleWorkflowTestCases } from '@adapter/outbound/persistence/workflow/drizzle-workflow-test-cases';
import { WorkflowTestCaseController } from '@adapter/inbound/http/workflow/workflow-test-case.controller';
import { WorkflowHistoryController } from '@adapter/inbound/http/workflow/workflow-history.controller';
import { DrizzleWorkflowStepStats } from '@adapter/outbound/persistence/workflow/drizzle-workflow-step-stats';
import { SCHEDULE_CALENDAR } from '@adapter/outbound/workflow/croner-next-fire';
import { AgentSettingsModule } from './agent-settings.module';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';
import { DecisionModule } from './decision.module';
import { FilesModule } from './files.module';
import { PermissionModule } from './permission.module';
import { SessionModule } from './session.module';
import { TranscriptModule } from './transcript.module';
import { WorkspaceModule } from './workspace.module';
import { MailModule } from './mail.module';
import { MAIL_BODY_RENDERER, MAIL_SENDER, USER_ADDRESS_BOOK } from '@application/mail';
import type { MailBodyRenderer, MailSender, UserAddressBook } from '@application/mail';
import { MailModuleWorkflowMail } from '@adapter/outbound/workflow/mail-module.workflow-mail';
import { WebhookAllowlistController } from '@adapter/inbound/http/workflow/webhook-allowlist.controller';
import { HttpWebhookCaller } from '@adapter/outbound/webhook/http-webhook.adapter';
import { nodeResolver, nodeTransport } from '@adapter/outbound/webhook/webhook-network';
import { DrizzleWorkflowDeliveries } from '@adapter/outbound/persistence/workflow/drizzle-workflow-deliveries';

/** The mail of the workflows, over `mail` (plan 37, B-06). */
const WORKFLOW_MAIL = Symbol('WorkflowMail');

/** The installation a workflow is checked and indexed against. */
const INSTALLATION = Symbol('WorkflowInstallation');

/**
 * The `workflow` module (plan 32, ADR-027): the definitions, their versions and activations, the
 * triggers and the runs. It reaches the others only through its own ports — the engines of the
 * session's registry, the allowlist of `workspace`, the facts on the bus — and nothing of the core
 * imports it.
 */
@Module({
  imports: [
    AgentSettingsModule,
    AuditModule,
    AuthModule,
    DecisionModule,
    FilesModule,
    MailModule,
    PermissionModule,
    SessionModule,
    TranscriptModule,
    WorkspaceModule,
  ],
  controllers: [
    WorkflowController,
    WorkflowActionController,
    WorkflowPatternController,
    WorkflowRunController,
    WorkflowExchangeController,
    WorkflowRunExchangeController,
    WorkflowTemplateController,
    WorkflowBuilderController,
    WebhookAllowlistController,
    WorkflowTestCaseController,
    WorkflowHistoryController,
  ],
  providers: [
    { provide: WORKFLOW_REPOSITORY, useClass: DrizzleWorkflowRepository },
    { provide: WORKFLOW_RUN_REPOSITORY, useClass: DrizzleWorkflowRunRepository },
    {
      provide: INSTALLATION,
      inject: [EngineRegistry, APP_CONFIG],
      useFactory: (engines: EngineRegistry, config: AppConfig): WorkflowInstallation =>
        new EngineRegistryWorkflowInstallation(
          engines,
          config.workflow.ceilings,
          homedir(),
          WORKFLOW_AVAILABILITY,
          new Re2PatternMatcher(),
        ),
    },
    {
      provide: WORKFLOW_MAIL,
      inject: [MAIL_SENDER, MAIL_BODY_RENDERER, USER_ADDRESS_BOOK, ID_GENERATOR],
      useFactory: (
        sender: MailSender,
        renderer: MailBodyRenderer,
        book: UserAddressBook,
        ids: IdGenerator,
      ): WorkflowMail => new MailModuleWorkflowMail(sender, renderer, book, ids),
    },
    { provide: WORKFLOW_DELIVERIES, useClass: DrizzleWorkflowDeliveries },
    {
      // One per process: a delivery in flight is found by its key, and `instance` names this boot.
      provide: DeliveryLedger,
      inject: [WORKFLOW_DELIVERIES, ID_GENERATOR, CLOCK, SCHEDULER],
      useFactory: (
        store: WorkflowDeliveries,
        ids: IdGenerator,
        clock: Clock,
        scheduler: Scheduler,
      ) =>
        new DeliveryLedger({
          store,
          ids,
          now: () => clock.now(),
          sleep: (ms) =>
            new Promise<void>((resolve) => {
              scheduler.after(ms, resolve);
            }),
          instance: ids.next(),
        }),
    },
    {
      provide: WorkflowValidator,
      inject: [
        INSTALLATION,
        ResolveWorkspaceUseCase,
        APP_CONFIG,
        WORKFLOW_MAIL,
        WEBHOOK_ALLOWLIST_SOURCE,
      ],
      useFactory: (
        installation: WorkflowInstallation,
        workspaces: ResolveWorkspaceUseCase,
        config: AppConfig,
        mail: WorkflowMail,
        webhooks: WebhookAllowlistSource,
      ) =>
        new WorkflowValidator(
          new YamlWorkflowSourceReader(() => config.workflow.imports.aliases),
          new AjvWorkflowSchema(),
          installation,
          new WorkspaceModuleWorkflowWorkspaces(workspaces),
          mail,
          webhooks,
        ),
    },
    {
      // The calls of `webhook.call` (plan 37, B-09): the ceilings are the configuration's own object,
      // read at each call — a change on the settings screen reaches the next one (`runtime`, D-27).
      provide: WEBHOOK_CALLER,
      inject: [WEBHOOK_ALLOWLIST_SOURCE, APP_CONFIG, LOGGER],
      useFactory: (allowlist: WebhookAllowlistSource, config: AppConfig, logger: Logger) =>
        new HttpWebhookCaller({
          allowlist,
          resolve: nodeResolver,
          transport: nodeTransport,
          limits: config.webhook,
          logger,
        }),
    },
    {
      provide: ListWebhooksUseCase,
      inject: [WEBHOOK_ALLOWLIST_SOURCE],
      useFactory: (allowlist: WebhookAllowlistSource) => new ListWebhooksUseCase(allowlist),
    },
    {
      // `webhook.call` (plan 37, B-10), registered beside `email.send`, over the same ledger.
      provide: WebhookCallAction,
      inject: [
        WorkflowActionRegistry,
        WEBHOOK_CALLER,
        WEBHOOK_ALLOWLIST_SOURCE,
        DeliveryLedger,
        AuditWorkflowTrail,
        CLOCK,
      ],
      useFactory: (
        registry: WorkflowActionRegistry,
        caller: WebhookCaller,
        allowlist: WebhookAllowlistSource,
        ledger: DeliveryLedger,
        trail: WorkflowTrail,
        clock: Clock,
      ) => {
        const action = new WebhookCallAction({ caller, allowlist, ledger, trail, clock });
        registry.register(action);
        return action;
      },
    },
    {
      // `email.send` (plan 37, B-06), registered beside the actions of plan 32.
      provide: EmailSendAction,
      inject: [
        WorkflowActionRegistry,
        WORKFLOW_MAIL,
        DeliveryLedger,
        WORKFLOW_REPOSITORY,
        DECISION_DESK,
        AuditWorkflowTrail,
        CLOCK,
      ],
      useFactory: (
        registry: WorkflowActionRegistry,
        mail: WorkflowMail,
        ledger: DeliveryLedger,
        workflows: WorkflowRepository,
        desk: DecisionDesk,
        trail: WorkflowTrail,
        clock: Clock,
      ) => {
        const text = new DocumentTranslator();
        const action = new EmailSendAction({
          mail,
          ledger,
          runs: new RunMarkdown(workflows, desk, new MarkdownRunReport(text)),
          text,
          trail,
          clock,
        });
        registry.register(action);
        return action;
      },
    },
    LoggingAdmissionObserver,
    LoggingGraphObserver,
    { provide: WorkflowPatternCatalogue, useValue: new WorkflowPatternCatalogue() },
    {
      provide: WorkflowActionCatalogue,
      inject: [INSTALLATION],
      useFactory: (installation: WorkflowInstallation) =>
        new WorkflowActionCatalogue(new AjvWorkflowSchema(), installation),
    },
    {
      provide: WorkflowGraphs,
      inject: [WorkflowActionCatalogue, INSTALLATION, LoggingGraphObserver],
      useFactory: (
        catalogue: WorkflowActionCatalogue,
        installation: WorkflowInstallation,
        observer: LoggingGraphObserver,
      ) =>
        new WorkflowGraphs(
          catalogue,
          installation,
          new DagreGraphLayout(),
          DEFAULT_GRAPH_SETTINGS,
          observer,
          () => performance.now(),
        ),
    },
    {
      provide: WorkflowDryRuns,
      inject: [WorkflowDefinitions, WorkflowValidator, INSTALLATION],
      useFactory: (
        definitions: WorkflowDefinitions,
        validator: WorkflowValidator,
        installation: WorkflowInstallation,
      ) => new WorkflowDryRuns(definitions, validator, installation),
    },
    { provide: WORKFLOW_TEST_CASES, useClass: DrizzleWorkflowTestCases },
    { provide: WORKFLOW_STEP_STATS, useClass: DrizzleWorkflowStepStats },
    {
      provide: WorkflowStepStats,
      inject: [WorkflowDefinitions, WORKFLOW_STEP_STATS],
      useFactory: (definitions: WorkflowDefinitions, source: WorkflowStepStatsSource) =>
        new WorkflowStepStats(definitions, source),
    },
    {
      provide: WorkflowActivationHistory,
      inject: [WorkflowDefinitions, WORKFLOW_REPOSITORY],
      useFactory: (definitions: WorkflowDefinitions, workflows: WorkflowRepository) =>
        new WorkflowActivationHistory(definitions, workflows),
    },
    {
      provide: WorkflowTestCases,
      inject: [
        WorkflowDefinitions,
        WORKFLOW_TEST_CASES,
        WorkflowValidator,
        INSTALLATION,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        definitions: WorkflowDefinitions,
        store: WorkflowTestCaseStore,
        validator: WorkflowValidator,
        installation: WorkflowInstallation,
        ids: IdGenerator,
        clock: Clock,
      ) => new WorkflowTestCases(definitions, store, validator, installation, ids, clock),
    },
    {
      provide: WorkflowScopes,
      inject: [WorkflowValidator],
      useFactory: (validator: WorkflowValidator) => new WorkflowScopes(validator),
    },
    {
      provide: WorkflowRunGraphs,
      inject: [
        WORKFLOW_RUN_REPOSITORY,
        WORKFLOW_REPOSITORY,
        WorkflowValidator,
        WorkflowGraphs,
        LoggingGraphObserver,
      ],
      useFactory: (
        runs: WorkflowRunRepository,
        workflows: WorkflowRepository,
        validator: WorkflowValidator,
        graphs: WorkflowGraphs,
        observer: LoggingGraphObserver,
      ) => new WorkflowRunGraphs(runs, workflows, validator, graphs, observer),
    },
    {
      provide: WorkflowDrawings,
      inject: [WorkflowValidator, WorkflowGraphs],
      useFactory: (validator: WorkflowValidator, graphs: WorkflowGraphs) =>
        new WorkflowDrawings(validator, graphs),
    },
    BusWorkflowNotices,
    {
      provide: TriggerIndex,
      inject: [WORKFLOW_REPOSITORY, INSTALLATION],
      useFactory: (workflows: WorkflowRepository, installation: WorkflowInstallation) =>
        new TriggerIndex(workflows, installation),
    },
    {
      provide: WorkflowAdmission,
      inject: [
        WORKFLOW_REPOSITORY,
        WORKFLOW_RUN_REPOSITORY,
        ID_GENERATOR,
        CLOCK,
        APP_CONFIG,
        LoggingAdmissionObserver,
      ],
      useFactory: (
        workflows: WorkflowRepository,
        runs: WorkflowRunRepository,
        ids: IdGenerator,
        clock: Clock,
        config: AppConfig,
        observer: LoggingAdmissionObserver,
      ) =>
        new WorkflowAdmission(
          workflows,
          runs,
          ids,
          clock,
          config.workflow.ceilings,
          config.workflow.held,
          observer,
        ),
    },
    {
      provide: WorkflowTriggers,
      inject: [TriggerIndex, WorkflowAdmission, INSTALLATION],
      useFactory: (
        index: TriggerIndex,
        admission: WorkflowAdmission,
        installation: WorkflowInstallation,
      ) => new WorkflowTriggers(index, admission, installation.matcher),
    },
    {
      provide: HeldTriggers,
      inject: [WORKFLOW_REPOSITORY, TriggerIndex, WorkflowAdmission, CLOCK],
      useFactory: (
        workflows: WorkflowRepository,
        index: TriggerIndex,
        admission: WorkflowAdmission,
        clock: Clock,
      ) => new HeldTriggers(workflows, index, admission, clock),
    },
    {
      provide: FolderTriggers,
      inject: [
        TriggerIndex,
        WorkflowTriggers,
        SCHEDULER,
        ID_GENERATOR,
        BusWorkflowNotices,
        APP_CONFIG,
        LOGGER,
      ],
      useFactory: (
        index: TriggerIndex,
        triggers: WorkflowTriggers,
        scheduler: Scheduler,
        ids: IdGenerator,
        notices: BusWorkflowNotices,
        config: AppConfig,
        logger: Logger,
      ) =>
        new FolderTriggers(
          index,
          new ChokidarWorkflowFolderWatcher(logger),
          triggers,
          scheduler,
          ids,
          notices,
          config.workflow.maxWatchers,
        ),
    },
    // Plan 37, F3: the schedules — their rows, written by the activation; the pass of their job.
    { provide: WORKFLOW_SCHEDULES, useClass: DrizzleWorkflowSchedules },
    {
      provide: ScheduleTriggers,
      inject: [TriggerIndex, WORKFLOW_SCHEDULES, CLOCK, WORKFLOW_REPOSITORY, BusWorkflowNotices],
      useFactory: (
        index: TriggerIndex,
        schedules: WorkflowSchedules,
        clock: Clock,
        workflows: WorkflowRepository,
        changes: BusWorkflowNotices,
      ) => new ScheduleTriggers(index, schedules, SCHEDULE_CALENDAR, clock, workflows, changes),
    },
    {
      provide: WorkflowScheduleReads,
      inject: [WORKFLOW_SCHEDULES, WORKFLOW_REPOSITORY],
      useFactory: (schedules: WorkflowSchedules, workflows: WorkflowRepository) =>
        new WorkflowScheduleReads(schedules, workflows),
    },
    {
      provide: ScheduleFiring,
      inject: [
        WORKFLOW_SCHEDULES,
        WORKFLOW_RUN_REPOSITORY,
        TriggerIndex,
        WorkflowTriggers,
        WORKFLOW_REPOSITORY,
        CLOCK,
        BusWorkflowNotices,
        AuditWorkflowTrail,
        APP_CONFIG,
      ],
      useFactory: (
        schedules: WorkflowSchedules,
        runs: WorkflowRunRepository,
        index: TriggerIndex,
        triggers: WorkflowTriggers,
        workflows: WorkflowRepository,
        clock: Clock,
        notices: BusWorkflowNotices,
        trail: WorkflowTrail,
        config: AppConfig,
      ) =>
        new ScheduleFiring({
          schedules,
          runs,
          index,
          triggers,
          workflows,
          next: SCHEDULE_CALENDAR.next,
          clock,
          notices,
          trail,
          changes: notices,
          // Read live: the cadence changes on the settings screen (D-27).
          tickMs: () => config.workflow.scheduleTickMs,
        }),
    },
    {
      provide: WorkflowDefinitions,
      inject: [
        WORKFLOW_REPOSITORY,
        WorkflowValidator,
        ID_GENERATOR,
        CLOCK,
        TriggerIndex,
        FolderTriggers,
        HeldTriggers,
        AuditWorkflowTrail,
        WorkflowRunControls,
        BusWorkflowNotices,
        ScheduleTriggers,
      ],
      useFactory: (
        workflows: WorkflowRepository,
        validator: WorkflowValidator,
        ids: IdGenerator,
        clock: Clock,
        index: TriggerIndex,
        folders: FolderTriggers,
        held: HeldTriggers,
        trail: WorkflowTrail,
        controls: WorkflowRunControls,
        changes: BusWorkflowNotices,
        schedules: ScheduleTriggers,
      ) =>
        new WorkflowDefinitions(
          workflows,
          validator,
          ids,
          clock,
          new Activations(index, [folders, schedules]),
          held,
          trail,
          controls,
          changes,
        ),
    },
    {
      provide: WorkflowManualRuns,
      inject: [
        WORKFLOW_REPOSITORY,
        TriggerIndex,
        WorkflowAdmission,
        ID_GENERATOR,
        CLOCK,
        AuditWorkflowTrail,
      ],
      useFactory: (
        workflows: WorkflowRepository,
        index: TriggerIndex,
        admission: WorkflowAdmission,
        ids: IdGenerator,
        clock: Clock,
        trail: WorkflowTrail,
      ) => new WorkflowManualRuns(workflows, index, admission, ids, clock, trail),
    },
    // Plan 34, F6 — the models of the product.
    {
      provide: WorkflowTemplates,
      inject: [
        WORKFLOW_REPOSITORY,
        WORKFLOW_RUN_REPOSITORY,
        WorkflowValidator,
        WorkflowDefinitions,
        WorkflowAdmission,
        INSTALLATION,
        ResolveWorkspaceUseCase,
        ID_GENERATOR,
        CLOCK,
        AuditWorkflowTrail,
      ],
      useFactory: (
        workflows: WorkflowRepository,
        runs: WorkflowRunRepository,
        validator: WorkflowValidator,
        definitions: WorkflowDefinitions,
        admission: WorkflowAdmission,
        installation: WorkflowInstallation,
        resolving: ResolveWorkspaceUseCase,
        ids: IdGenerator,
        clock: Clock,
        trail: WorkflowTrail,
      ) =>
        new WorkflowTemplates(
          workflows,
          runs,
          validator,
          definitions,
          admission,
          installation,
          new WorkspaceModuleWorkflowWorkspaces(resolving),
          ids,
          clock,
          trail,
        ),
    },
    WorkflowTriggerListeners,
    WorkflowBuilderListeners,
    { provide: BuilderConversations, useFactory: () => new BuilderConversations() },
    {
      provide: WorkflowBuilder,
      inject: [
        WorkflowDefinitions,
        StartSessionUseCase,
        PromptSessionUseCase,
        InterruptSessionUseCase,
        CloseSessionUseCase,
        EngineRegistry,
        ReadModelsUseCase,
        WorkflowActionCatalogue,
        WorkflowValidator,
        WorkflowDrawings,
        BuilderConversations,
        AuditWorkflowTrail,
        ID_GENERATOR,
        CLOCK,
        LOGGER,
        EventEmitter2,
        WORKFLOW_RUN_REPOSITORY,
        WORKFLOW_REPOSITORY,
        ReadFileUseCase,
      ],
      useFactory: (
        definitions: WorkflowDefinitions,
        starting: StartSessionUseCase,
        prompting: PromptSessionUseCase,
        interrupting: InterruptSessionUseCase,
        closing: CloseSessionUseCase,
        engines: EngineRegistry,
        readModels: ReadModelsUseCase,
        catalogue: WorkflowActionCatalogue,
        validator: WorkflowValidator,
        drawings: WorkflowDrawings,
        conversations: BuilderConversations,
        trail: WorkflowTrail,
        ids: IdGenerator,
        clock: Clock,
        logger: Logger,
        emitter: EventEmitter2,
        runs: WorkflowRunRepository,
        workflows: WorkflowRepository,
        reading: ReadFileUseCase,
      ) => {
        const models = new AgentSettingsBuilderModels(readModels, engines, logger);
        return new WorkflowBuilder(
          definitions,
          new SessionModuleBuilderSessions(
            starting,
            prompting,
            interrupting,
            closing,
            engines,
            logger,
          ),
          models,
          new BuilderFactsReader(new AjvWorkflowSchema(), catalogue, models),
          validator,
          drawings,
          conversations,
          trail,
          new LoggingBuilderObserver(logger, emitter),
          ids,
          clock,
          new BuilderFailures(runs, workflows),
          new FilesModuleBuilderFiles(reading, logger),
        );
      },
    },
    BusRunEvents,
    AuditWorkflowTrail,
    { provide: WorkflowRunWatchers, useFactory: () => new WorkflowRunWatchers() },
    {
      provide: WORKFLOW_SESSIONS,
      inject: [
        StartSessionUseCase,
        PromptSessionUseCase,
        InterruptSessionUseCase,
        CloseSessionUseCase,
        SessionRegistry,
        EngineRegistry,
        LOGGER,
        GrantSessionRuleUseCase,
      ],
      useFactory: (
        starting: StartSessionUseCase,
        prompting: PromptSessionUseCase,
        interrupting: InterruptSessionUseCase,
        closing: CloseSessionUseCase,
        registry: SessionRegistry,
        engines: EngineRegistry,
        logger: Logger,
        granting: GrantSessionRuleUseCase,
      ): WorkflowSessions =>
        new SessionModuleWorkflowSessions(
          starting,
          prompting,
          interrupting,
          closing,
          registry,
          engines,
          logger,
          granting,
        ),
    },
    {
      provide: DECISION_DESK,
      inject: [OpenDecisionUseCase, ReadDecisionsUseCase, LOGGER, CloseDecisionUseCase],
      useFactory: (
        opening: OpenDecisionUseCase,
        reading: ReadDecisionsUseCase,
        logger: Logger,
        closing: CloseDecisionUseCase,
      ): DecisionDesk => new DecisionModuleDecisionDesk(opening, reading, logger, closing),
    },
    {
      provide: WorkflowRunReads,
      inject: [WORKFLOW_RUN_REPOSITORY, WORKFLOW_REPOSITORY, DECISION_DESK, CLOCK],
      useFactory: (
        runs: WorkflowRunRepository,
        workflows: WorkflowRepository,
        desk: DecisionDesk,
        clock: Clock,
      ) => new WorkflowRunReads(runs, workflows, desk, new YamlRunCodec(), clock),
    },
    // The handlers of the actions of plan 32 (F5) — `notify` is registered by `notification`, which
    // the arrow points from; plans 34, 35 and 37 add theirs.
    {
      provide: WorkflowActionRegistry,
      inject: [
        WORKFLOW_SESSIONS,
        DECISION_DESK,
        TriggerIndex,
        WorkflowAdmission,
        WORKFLOW_RUN_REPOSITORY,
        INSTALLATION,
        CLOCK,
        RunCommands,
        COMMAND_RULES,
        AuditWorkflowTrail,
        APP_CONFIG,
        GIT_PORT,
        QUESTION_ANSWERS,
        Responders,
      ],
      useFactory: (
        sessions: WorkflowSessions,
        desk: DecisionDesk,
        index: TriggerIndex,
        admission: WorkflowAdmission,
        runs: WorkflowRunRepository,
        installation: WorkflowInstallation,
        clock: Clock,
        commands: RunCommands,
        rules: CommandRules,
        trail: AuditWorkflowTrail,
        config: AppConfig,
        git: GitPort,
        answers: QuestionAnswers,
        responders: Responders,
      ) =>
        new WorkflowActionRegistry([
          // Plan 35, B-19: the architect reads a note's open decisions first, in `autonomous`.
          new SessionStartAction(sessions, desk, new NoteArchitect(sessions)),
          new SessionPromptAction(sessions),
          new SessionControlAction('session.interrupt', sessions),
          new SessionControlAction('session.close', sessions),
          new DecisionRequestAction(desk, clock),
          new WaitAction(clock, installation.matcher),
          new WorkflowRunAction(index, admission, runs),
          // Plan 34 — the loops of the chained work.
          new ForeachAction(WORKFLOW_MAX_ITEMS),
          new RepeatAction(),
          new DiagnoseAction(sessions),
          // Plan 34, F4 — the decisions of a run asked before its work starts.
          new PreflightAction(rules, git, runs, sessions, desk),
          new VerifyAction(commands, rules, desk, trail, clock, {
            // A getter: the ceiling changes on the settings screen (ADR-033).
            get logMaxBytes() {
              return config.workflow.runImports.logBytes;
            },
          }),
          // Plan 35 — a workflow answers a question or a plan of a session.
          new QuestionAnswerAction(
            answers,
            new ResponderAction('question.answer', sessions, answers, responders, clock),
          ),
          new PlanDecideAction(
            answers,
            new ResponderAction('plan.decide', sessions, answers, responders, clock),
          ),
        ]),
    },
    // Plan 35 — who takes a question or a plan, and how a run answers it.
    { provide: AnswerConflicts, useFactory: () => new AnswerConflicts() },
    {
      provide: Responders,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new Responders(() => config.workflow.maxResponders),
    },
    InterruptResponderOnHandOver,
    {
      provide: AnswerClaims,
      inject: [
        TriggerIndex,
        WorkflowAdmission,
        WORKFLOW_REPOSITORY,
        INSTALLATION,
        AnswerConflicts,
        LOGGER,
      ],
      useFactory: (
        index: TriggerIndex,
        admission: WorkflowAdmission,
        workflows: WorkflowRepository,
        installation: WorkflowInstallation,
        conflicts: AnswerConflicts,
        logger: Logger,
      ) =>
        new AnswerClaims(
          index,
          admission,
          workflows,
          installation.matcher,
          conflicts,
          (workflowId, requestId, reason) => {
            logger.debug(
              { op: 'workflow.claim', layer: 'adapter', workflowId, requestId, reason },
              'a workflow that would answer the request did not take it',
            );
          },
        ),
    },
    {
      provide: QUESTION_ANSWERS,
      inject: [
        PermissionRegistry,
        PermissionSettlement,
        HandOverToHumanUseCase,
        CLOCK,
        SetSessionPermissionModeUseCase,
        PERMISSION_REQUEST_REPOSITORY,
      ],
      useFactory: (
        registry: PermissionRegistry,
        settlement: PermissionSettlement,
        handOver: HandOverToHumanUseCase,
        clock: Clock,
        setMode: SetSessionPermissionModeUseCase,
        requests: PermissionRequestRepository,
      ) =>
        new PermissionQuestionAnswers(
          new AnswerAsWorkflowUseCase(
            registry,
            settlement,
            handOver,
            clock,
            new SessionModeSetterAdapter(setMode),
          ),
          handOver,
          registry,
          requests,
        ),
    },
    {
      // The architect and the reviewer of the profiles, beside the batches (plan 35, B-17).
      provide: ProfileAnswers,
      inject: [
        WORKFLOW_RUN_REPOSITORY,
        WorkflowRunExecutor,
        WORKFLOW_SESSIONS,
        QUESTION_ANSWERS,
        Responders,
        SCHEDULER,
        CLOCK,
        LOGGER,
      ],
      useFactory: (
        runs: WorkflowRunRepository,
        executor: WorkflowRunExecutor,
        sessions: WorkflowSessions,
        answers: QuestionAnswers,
        responders: Responders,
        scheduler: Scheduler,
        clock: Clock,
        logger: Logger,
      ) =>
        new ProfileAnswers(
          runs,
          executor,
          {
            question: new ResponderAction('question.answer', sessions, answers, responders, clock),
            plan: new ResponderAction('plan.decide', sessions, answers, responders, clock),
          },
          answers,
          scheduler,
          clock,
          (runId, requestId, said) => {
            logger.debug(
              { op: 'workflow.profile', layer: 'adapter', runId, requestId, said },
              'a responder of the profile answered a request of the run',
            );
          },
        ),
    },
    {
      // The workflow module's responder in the permission module's slot (plan 35, B-10).
      provide: WorkflowQuestionResponder,
      inject: [QUESTION_RESPONDER, AnswerClaims, SessionRegistry, Responders, ProfileAnswers],
      useFactory: (
        slot: QuestionResponders,
        claims: AnswerClaims,
        sessions: SessionRegistry,
        responders: Responders,
        profiles: ProfileAnswers,
      ) => {
        const responder = new WorkflowQuestionResponder(claims, sessions, responders, profiles);
        slot.use(responder);
        return responder;
      },
    },
    {
      provide: WorkflowRunExecutor,
      inject: [
        WORKFLOW_RUN_REPOSITORY,
        WORKFLOW_REPOSITORY,
        WorkflowActionRegistry,
        INSTALLATION,
        SessionRegistry,
        BusRunEvents,
        CLOCK,
        SCHEDULER,
        LOGGER,
        RunCommands,
        DECISION_DESK,
      ],
      useFactory: (
        runs: WorkflowRunRepository,
        workflows: WorkflowRepository,
        actions: WorkflowActionRegistry,
        installation: WorkflowInstallation,
        registry: SessionRegistry,
        events: RunEvents,
        clock: Clock,
        scheduler: Scheduler,
        logger: Logger,
        commands: RunCommands,
        desk: DecisionDesk,
      ) => {
        const executor = new WorkflowRunExecutor(
          runs,
          workflows,
          actions,
          installation,
          new RegistryRunSessions(registry, installation, logger),
          events,
          clock,
          scheduler,
          WORKFLOW_REMEDIATIONS,
        );
        // An escalated batch opens the decision with its remediations (plan 34, B-18).
        executor.attachEscalations(new RunEscalations(desk));
        // The end of a command of a verification wakes its run (plan 34, B-12).
        commands.attach(
          (runId, fact) => executor.wake(runId, fact),
          (runId, error) => {
            events.crashed(runId, error);
          },
        );
        return executor;
      },
    },
    // Plan 34, F2 — the commands of the verifications and the rules that let them run.
    {
      provide: RunCommands,
      inject: [LOGGER],
      useFactory: (logger: Logger) =>
        new RunCommands(new ShellCommandRunner(commandEnvironment(process.env), logger)),
    },
    {
      provide: COMMAND_RULES,
      inject: [
        EvaluatePermissionUseCase,
        GrantPermissionRuleUseCase,
        RevokePermissionRulesUseCase,
        LOGGER,
        INSTALLATION,
      ],
      useFactory: (
        evaluate: EvaluatePermissionUseCase,
        grant: GrantPermissionRuleUseCase,
        revoke: RevokePermissionRulesUseCase,
        logger: Logger,
        installation: WorkflowInstallation,
      ) =>
        new PermissionModuleCommandRules(evaluate, grant, revoke, logger, () =>
          installation.defaultEngine(),
        ),
    },
    {
      provide: VerificationRelease,
      inject: [WORKFLOW_RUN_REPOSITORY, COMMAND_RULES, RunCommands],
      useFactory: (runs: WorkflowRunRepository, rules: CommandRules, commands: RunCommands) =>
        new VerificationRelease(runs, rules, commands),
    },
    WorkflowVerificationListener,
    {
      provide: WorkflowRunRemediations,
      inject: [
        WORKFLOW_RUN_REPOSITORY,
        WorkflowRunExecutor,
        ID_GENERATOR,
        CLOCK,
        APP_CONFIG,
        AuditWorkflowTrail,
        WORKFLOW_REPOSITORY,
        COMMAND_RULES,
        DECISION_DESK,
      ],
      useFactory: (
        runs: WorkflowRunRepository,
        executor: WorkflowRunExecutor,
        ids: IdGenerator,
        clock: Clock,
        config: AppConfig,
        trail: WorkflowTrail,
        workflows: WorkflowRepository,
        rules: CommandRules,
        desk: DecisionDesk,
      ) => {
        const remediations = new WorkflowRunRemediations(
          runs,
          executor,
          ids,
          clock,
          config.workflow.ceilings,
          trail,
          // Plan 34, F3: the remediations of the chained work, and the decisions of escalations.
          new WorkRemediations({
            workflows,
            rules,
            ceilings: config.workflow.ceilings,
            home: homedir(),
          }),
          new RunEscalations(desk),
        );
        // What a run's profile decides without a person applies these remediations (plan 34, B-22).
        executor.attachProfile(new RunAutonomy(remediations));
        return remediations;
      },
    },
    // Plan 34, F4 — git: a branch per run of work, a commit per batch, never a push.
    { provide: GIT_PORT, useClass: ProcessGit },
    {
      provide: RunGit,
      inject: [GIT_PORT, AuditWorkflowTrail, CLOCK, WorkflowRunExecutor],
      useFactory: (
        git: GitPort,
        trail: WorkflowTrail,
        clock: Clock,
        executor: WorkflowRunExecutor,
      ) => {
        const runGit = new RunGit(git, trail, clock);
        executor.attachGit(runGit);
        return runGit;
      },
    },
    // Plan 34, F7 — what backs the panel's batches and errors: a log, a diff.
    {
      provide: WorkflowRunEvidence,
      inject: [WORKFLOW_RUN_REPOSITORY, DrizzleRunSnapshots, GIT_PORT],
      useFactory: (runs: WorkflowRunRepository, snapshots: RunSnapshots, git: GitPort) =>
        new WorkflowRunEvidence(runs, snapshots, git),
    },
    {
      provide: WorkflowItemControls,
      inject: [
        WORKFLOW_RUN_REPOSITORY,
        WorkflowRunExecutor,
        WorkflowRunRemediations,
        ID_GENERATOR,
        CLOCK,
        AuditWorkflowTrail,
        RunGit,
      ],
      useFactory: (
        runs: WorkflowRunRepository,
        executor: WorkflowRunExecutor,
        remediations: WorkflowRunRemediations,
        ids: IdGenerator,
        clock: Clock,
        trail: WorkflowTrail,
        runGit: RunGit,
      ) => new WorkflowItemControls(runs, executor, remediations, ids, clock, trail, runGit),
    },
    {
      provide: WORKFLOW_IMPORT_LIMITS,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => config.workflow.imports,
    },
    {
      provide: WorkflowExchange,
      inject: [
        WORKFLOW_REPOSITORY,
        WorkflowDefinitions,
        WorkflowValidator,
        CreateEntryUseCase,
        SaveFileUseCase,
        ReadFileUseCase,
        APP_CONFIG,
        CLOCK,
        AuditWorkflowTrail,
        LOGGER,
        WorkflowTestCases,
      ],
      useFactory: (
        workflows: WorkflowRepository,
        definitions: WorkflowDefinitions,
        validator: WorkflowValidator,
        creating: CreateEntryUseCase,
        saving: SaveFileUseCase,
        reading: ReadFileUseCase,
        config: AppConfig,
        clock: Clock,
        trail: WorkflowTrail,
        logger: Logger,
        testCases: WorkflowTestCases,
      ) =>
        new WorkflowExchange(
          workflows,
          definitions,
          validator,
          new FilesModuleWorkflowFiles(creating, saving, reading, logger),
          new ZipWorkflowArchives(),
          config.workflow.imports,
          clock,
          trail,
          testCases,
          new YamlTestCaseBlock(),
        ),
    },
    {
      provide: WorkflowRunControls,
      inject: [
        WORKFLOW_RUN_REPOSITORY,
        WorkflowRunExecutor,
        WORKFLOW_SESSIONS,
        ID_GENERATOR,
        CLOCK,
        APP_CONFIG,
        AuditWorkflowTrail,
      ],
      useFactory: (
        runs: WorkflowRunRepository,
        executor: WorkflowRunExecutor,
        sessions: WorkflowSessions,
        ids: IdGenerator,
        clock: Clock,
        config: AppConfig,
        trail: WorkflowTrail,
      ) =>
        new WorkflowRunControls(
          runs,
          executor,
          sessions,
          ids,
          clock,
          config.workflow.ceilings,
          trail,
        ),
    },
    {
      provide: WorkflowBootRecovery,
      inject: [WORKFLOW_RUN_REPOSITORY, WorkflowRunExecutor, CLOCK],
      useFactory: (runs: WorkflowRunRepository, executor: WorkflowRunExecutor, clock: Clock) =>
        new WorkflowBootRecovery(runs, executor, clock),
    },
    // Plan 34, B-24 — the questions a run's session holds before it parks.
    {
      provide: RunParking,
      inject: [WorkflowRunExecutor, SCHEDULER],
      useFactory: (executor: WorkflowRunExecutor, scheduler: Scheduler) =>
        new RunParking(executor, scheduler),
    },
    WorkflowRunListeners,
    {
      provide: WorkflowRunsBoot,
      inject: [WorkflowBootRecovery, LOGGER],
      useFactory: (recovery: WorkflowBootRecovery, logger: Logger) =>
        new WorkflowRunsBoot(recovery, logger),
    },
    {
      provide: WorkflowTriggersBoot,
      inject: [TriggerIndex, FolderTriggers, ScheduleTriggers, ScheduleFiring, CLOCK],
      useFactory: (
        index: TriggerIndex,
        folders: FolderTriggers,
        triggers: ScheduleTriggers,
        firing: ScheduleFiring,
        clock: Clock,
      ) => new WorkflowTriggersBoot(index, folders, { triggers, firing, clock }),
    },
    {
      provide: WorkflowScheduleJob,
      inject: [ScheduleFiring, SCHEDULER, LOGGER, APP_CONFIG],
      useFactory: (
        firing: ScheduleFiring,
        scheduler: Scheduler,
        logger: Logger,
        config: AppConfig,
      ) => new WorkflowScheduleJob(firing, scheduler, logger, config.workflow),
    },
    // The exchange of runs (plan 33, F1): the snapshots and the export, the retention and its job.
    { provide: DrizzleRunSnapshots, useClass: DrizzleRunSnapshots },
    { provide: DrizzleRunRetentionStore, useClass: DrizzleRunRetentionStore },
    {
      provide: RunExport,
      inject: [DrizzleRunSnapshots, DECISION_DESK, APP_CONFIG, CLOCK, AuditWorkflowTrail],
      useFactory: (
        snapshots: DrizzleRunSnapshots,
        desk: DecisionDesk,
        config: AppConfig,
        clock: Clock,
        trail: WorkflowTrail,
      ) => {
        const text = new DocumentTranslator();
        return new RunExport(
          snapshots,
          desk,
          new YamlRunCodec(),
          new MarkdownRunReport(text),
          new YazlRunArchiveWriter(),
          text,
          config.workflow.runExports,
          clock,
          trail,
        );
      },
    },
    { provide: DrizzleRunImportStore, useClass: DrizzleRunImportStore },
    { provide: RUN_CONVERSATIONS, useClass: TranscriptRegistryRunConversations },
    {
      provide: RunImport,
      inject: [
        WorkflowValidator,
        DrizzleRunImportStore,
        BusWorkflowNotices,
        APP_CONFIG,
        ID_GENERATOR,
        CLOCK,
        AuditWorkflowTrail,
      ],
      useFactory: (
        validator: WorkflowValidator,
        store: DrizzleRunImportStore,
        notices: BusWorkflowNotices,
        config: AppConfig,
        ids: IdGenerator,
        clock: Clock,
        trail: WorkflowTrail,
      ) =>
        new RunImport(
          new YauzlRunArchiveReader(),
          new AjvRunSchema(),
          validator,
          store,
          notices,
          config.workflow.runImports,
          ids,
          clock,
          trail,
        ),
    },
    {
      provide: RunRetentionSweep,
      inject: [DrizzleRunRetentionStore, CLOCK],
      useFactory: (store: DrizzleRunRetentionStore, clock: Clock) =>
        new RunRetentionSweep(store, clock),
    },
    {
      provide: WorkflowRunRetentionJob,
      inject: [RunRetentionSweep, SCHEDULER, LOGGER],
      useFactory: (retention: RunRetentionSweep, scheduler: Scheduler, logger: Logger) =>
        new WorkflowRunRetentionJob(retention, scheduler, logger),
    },
    {
      provide: WorkflowTriggerSweepJob,
      inject: [HeldTriggers, FolderTriggers, SCHEDULER, LOGGER],
      useFactory: (
        held: HeldTriggers,
        folders: FolderTriggers,
        scheduler: Scheduler,
        logger: Logger,
      ) => new WorkflowTriggerSweepJob(held, folders, scheduler, logger),
    },
  ],
  exports: [
    WORKFLOW_REPOSITORY,
    WORKFLOW_RUN_REPOSITORY,
    WorkflowActionRegistry,
    WorkflowRunExecutor,
    WorkflowRunWatchers,
    LoggingAdmissionObserver,
    WorkflowValidator,
    WorkflowDefinitions,
    TriggerIndex,
    WorkflowTriggers,
    WorkflowExchange,
    RunImport,
    WorkflowBuilder,
  ],
})
export class WorkflowModule {}
