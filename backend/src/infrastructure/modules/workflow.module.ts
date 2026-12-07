import { homedir } from 'node:os';

import { Module } from '@nestjs/common';

import {
  Activations,
  FolderTriggers,
  WorkflowActionRegistry,
  WorkflowBootRecovery,
  WorkflowRunExecutor,
  WorkflowRunRemediations,
  WorkflowRunWatchers,
  HeldTriggers,
  PLAN_32_AVAILABILITY,
  TriggerIndex,
  WORKFLOW_REPOSITORY,
  WORKFLOW_RUN_REPOSITORY,
  WorkflowAdmission,
  WorkflowDefinitions,
  WorkflowManualRuns,
  WorkflowTriggers,
  WorkflowValidator,
} from '@application/workflow';
import type {
  RunEvents,
  WorkflowInstallation,
  WorkflowRepository,
  WorkflowRunRepository,
  WorkflowTrail,
} from '@application/workflow';
import { EngineRegistry, SessionRegistry } from '@application/session';
import { CLOCK, ID_GENERATOR, SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import { ResolveWorkspaceUseCase } from '@application/workspace';
import type { Clock, IdGenerator } from '@domain/shared';
import { WorkflowController } from '@adapter/inbound/http/workflow/workflow.controller';
import { WorkflowRunController } from '@adapter/inbound/http/workflow/workflow-run.controller';
import { DrizzleWorkflowRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow.repository';
import { DrizzleWorkflowRunRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow-run.repository';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { ChokidarWorkflowFolderWatcher } from '@adapter/outbound/workflow/chokidar-folder.watcher';
import { EngineRegistryWorkflowInstallation } from '@adapter/outbound/workflow/engine-registry.workflow-installation';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import {
  AuditWorkflowTrail,
  BusRunEvents,
  RegistryRunSessions,
} from '@adapter/outbound/workflow/run-engine.adapters';
import { WorkflowRunListeners } from '@adapter/outbound/workflow/workflow-run.listeners';
import {
  BusWorkflowNotices,
  LoggingAdmissionObserver,
} from '@adapter/outbound/workflow/workflow-observers';
import { WorkflowTriggerListeners } from '@adapter/outbound/workflow/workflow-trigger.listeners';
import { WorkspaceModuleWorkflowWorkspaces } from '@adapter/outbound/workflow/workspace-module.workflow-workspaces';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import {
  WorkflowRunsBoot,
  WorkflowTriggerSweepJob,
  WorkflowTriggersBoot,
} from '../jobs/workflow-jobs';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';
import { SessionModule } from './session.module';
import { WorkspaceModule } from './workspace.module';

/** The installation a workflow is checked and indexed against. */
const INSTALLATION = Symbol('WorkflowInstallation');

/**
 * The `workflow` module (plan 32, ADR-027): the definitions, their versions and activations, the
 * triggers and the runs. It reaches the others only through its own ports — the engines of the
 * session's registry, the allowlist of `workspace`, the facts on the bus — and nothing of the core
 * imports it.
 */
@Module({
  imports: [AuditModule, AuthModule, SessionModule, WorkspaceModule],
  controllers: [WorkflowController, WorkflowRunController],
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
          PLAN_32_AVAILABILITY,
          new Re2PatternMatcher(),
        ),
    },
    {
      provide: WorkflowValidator,
      inject: [INSTALLATION, ResolveWorkspaceUseCase],
      useFactory: (installation: WorkflowInstallation, workspaces: ResolveWorkspaceUseCase) =>
        new WorkflowValidator(
          new YamlWorkflowSourceReader(),
          new AjvWorkflowSchema(),
          installation,
          new WorkspaceModuleWorkflowWorkspaces(workspaces),
        ),
    },
    LoggingAdmissionObserver,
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
      ) =>
        new WorkflowDefinitions(
          workflows,
          validator,
          ids,
          clock,
          new Activations(index, [folders]),
          held,
          trail,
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
    WorkflowTriggerListeners,
    BusRunEvents,
    AuditWorkflowTrail,
    { provide: WorkflowRunWatchers, useFactory: () => new WorkflowRunWatchers() },
    // The handlers of the actions: the ones of plan 32 come with F5; plans 34, 35 and 37 add theirs.
    { provide: WorkflowActionRegistry, useFactory: () => new WorkflowActionRegistry() },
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
      ) =>
        new WorkflowRunExecutor(
          runs,
          workflows,
          actions,
          installation,
          new RegistryRunSessions(registry, installation, logger),
          events,
          clock,
          scheduler,
        ),
    },
    {
      provide: WorkflowRunRemediations,
      inject: [
        WORKFLOW_RUN_REPOSITORY,
        WorkflowRunExecutor,
        ID_GENERATOR,
        CLOCK,
        APP_CONFIG,
        AuditWorkflowTrail,
      ],
      useFactory: (
        runs: WorkflowRunRepository,
        executor: WorkflowRunExecutor,
        ids: IdGenerator,
        clock: Clock,
        config: AppConfig,
        trail: WorkflowTrail,
      ) => new WorkflowRunRemediations(runs, executor, ids, clock, config.workflow.ceilings, trail),
    },
    {
      provide: WorkflowBootRecovery,
      inject: [WORKFLOW_RUN_REPOSITORY, WorkflowRunExecutor],
      useFactory: (runs: WorkflowRunRepository, executor: WorkflowRunExecutor) =>
        new WorkflowBootRecovery(runs, executor),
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
      inject: [TriggerIndex, FolderTriggers],
      useFactory: (index: TriggerIndex, folders: FolderTriggers) =>
        new WorkflowTriggersBoot(index, folders),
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
  ],
})
export class WorkflowModule {}
