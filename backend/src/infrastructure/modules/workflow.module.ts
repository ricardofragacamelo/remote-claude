import { homedir } from 'node:os';

import { Module } from '@nestjs/common';

import {
  Activations,
  FolderTriggers,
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
  WorkflowInstallation,
  WorkflowRepository,
  WorkflowRunRepository,
} from '@application/workflow';
import { EngineRegistry } from '@application/session';
import { CLOCK, ID_GENERATOR, SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import { ResolveWorkspaceUseCase } from '@application/workspace';
import type { Clock, IdGenerator } from '@domain/shared';
import { WorkflowController } from '@adapter/inbound/http/workflow/workflow.controller';
import { DrizzleWorkflowRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow.repository';
import { DrizzleWorkflowRunRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow-run.repository';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { ChokidarWorkflowFolderWatcher } from '@adapter/outbound/workflow/chokidar-folder.watcher';
import { EngineRegistryWorkflowInstallation } from '@adapter/outbound/workflow/engine-registry.workflow-installation';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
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
import { WorkflowTriggerSweepJob, WorkflowTriggersBoot } from '../jobs/workflow-jobs';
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
  imports: [AuthModule, SessionModule, WorkspaceModule],
  controllers: [WorkflowController],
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
      ],
      useFactory: (
        workflows: WorkflowRepository,
        validator: WorkflowValidator,
        ids: IdGenerator,
        clock: Clock,
        index: TriggerIndex,
        folders: FolderTriggers,
        held: HeldTriggers,
      ) =>
        new WorkflowDefinitions(
          workflows,
          validator,
          ids,
          clock,
          new Activations(index, [folders]),
          held,
        ),
    },
    {
      provide: WorkflowManualRuns,
      inject: [WORKFLOW_REPOSITORY, TriggerIndex, WorkflowAdmission, ID_GENERATOR, CLOCK],
      useFactory: (
        workflows: WorkflowRepository,
        index: TriggerIndex,
        admission: WorkflowAdmission,
        ids: IdGenerator,
        clock: Clock,
      ) => new WorkflowManualRuns(workflows, index, admission, ids, clock),
    },
    WorkflowTriggerListeners,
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
    WorkflowValidator,
    WorkflowDefinitions,
    TriggerIndex,
    WorkflowTriggers,
  ],
})
export class WorkflowModule {}
