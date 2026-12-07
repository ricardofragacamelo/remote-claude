import { homedir } from 'node:os';

import { Module } from '@nestjs/common';

import {
  PLAN_32_AVAILABILITY,
  WORKFLOW_REPOSITORY,
  WORKFLOW_RUN_REPOSITORY,
  WorkflowDefinitions,
  WorkflowValidator,
} from '@application/workflow';
import type { WorkflowRepository } from '@application/workflow';
import { EngineRegistry } from '@application/session';
import { ID_GENERATOR, CLOCK } from '@application/shared';
import { ResolveWorkspaceUseCase } from '@application/workspace';
import type { Clock, IdGenerator } from '@domain/shared';
import { WorkflowController } from '@adapter/inbound/http/workflow/workflow.controller';
import { DrizzleWorkflowRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow.repository';
import { DrizzleWorkflowRunRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow-run.repository';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { EngineRegistryWorkflowInstallation } from '@adapter/outbound/workflow/engine-registry.workflow-installation';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { WorkspaceModuleWorkflowWorkspaces } from '@adapter/outbound/workflow/workspace-module.workflow-workspaces';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { AuthModule } from './auth.module';
import { SessionModule } from './session.module';
import { WorkspaceModule } from './workspace.module';

/**
 * The `workflow` module (plan 32, ADR-027): the definitions, their versions and activations, and
 * the runs. It reaches the others only through its own ports — the engines of the session's
 * registry, the allowlist of `workspace` — and nothing of the core imports it.
 */
@Module({
  imports: [AuthModule, SessionModule, WorkspaceModule],
  controllers: [WorkflowController],
  providers: [
    { provide: WORKFLOW_REPOSITORY, useClass: DrizzleWorkflowRepository },
    { provide: WORKFLOW_RUN_REPOSITORY, useClass: DrizzleWorkflowRunRepository },
    {
      provide: WorkflowValidator,
      inject: [EngineRegistry, ResolveWorkspaceUseCase, APP_CONFIG],
      useFactory: (
        engines: EngineRegistry,
        workspaces: ResolveWorkspaceUseCase,
        config: AppConfig,
      ) =>
        new WorkflowValidator(
          new YamlWorkflowSourceReader(),
          new AjvWorkflowSchema(),
          new EngineRegistryWorkflowInstallation(
            engines,
            config.workflow.ceilings,
            homedir(),
            PLAN_32_AVAILABILITY,
            new Re2PatternMatcher(),
          ),
          new WorkspaceModuleWorkflowWorkspaces(workspaces),
        ),
    },
    {
      provide: WorkflowDefinitions,
      inject: [WORKFLOW_REPOSITORY, WorkflowValidator, ID_GENERATOR, CLOCK],
      useFactory: (
        workflows: WorkflowRepository,
        validator: WorkflowValidator,
        ids: IdGenerator,
        clock: Clock,
      ) => new WorkflowDefinitions(workflows, validator, ids, clock),
    },
  ],
  exports: [WORKFLOW_REPOSITORY, WORKFLOW_RUN_REPOSITORY, WorkflowValidator, WorkflowDefinitions],
})
export class WorkflowModule {}
