import path from 'node:path';

import { EngineCapabilityUnavailableError } from '@domain/engine';
import type { Clock, IdGenerator } from '@domain/shared';
import {
  parseDuration,
  WorkflowFolderNotAllowedError,
  WorkflowInputsInvalidError,
  WorkflowTemplateUnknownError,
} from '@domain/workflow';
import type { AutonomyProfileName, WorkflowDefinition } from '@domain/workflow';
import type { WorkflowAdmission } from '../admission';
import type { WorkflowTrail } from '../ports/run-engine.port';
import type { WorkflowInstallation } from '../ports/workflow-installation.port';
import type { WorkflowRunRepository } from '../ports/workflow-run.repository';
import type { StoredWorkflow, WorkflowRepository } from '../ports/workflow.repository';
import type { WorkflowWorkspaces } from '../ports/workflow-workspaces.port';
import type { WorkflowValidator } from '../validate-workflow';
import type { WorkflowDefinitions } from '../workflow-definitions.use-cases';
import { versionDraft } from '../workflow-definitions.use-cases';
import { answer, checkedInputs } from '../workflow-runs.use-cases';
import type { ManualRunStarted } from '../workflow-runs.use-cases';
import { WORKFLOW_TEMPLATES } from './templates';
import type { TemplateInput, TemplateParams, WorkflowTemplate } from './templates';

/** A model as the catalogue shows it (B-28): its keys, its form, and whether it runs here. */
export interface TemplateView {
  readonly id: string;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly inputs: readonly TemplateInput[];
  /** `false` on an engine without structured output — a note is one (S-166). */
  readonly available: boolean;
  /** The engine reports cost: the form offers a budget, never demands one (D-29, D-84). */
  readonly budgetRequired: boolean;
}

/** A run of a model, as the form asks for it (B-28). */
export interface TemplateRunRequest {
  readonly inputs: Readonly<Record<string, unknown>>;
  readonly workspace: string;
  readonly autonomy: AutonomyProfileName;
  readonly engine?: string | null;
  /** The model and the effort of that engine — `null` for its configured defaults (ADR-034). */
  readonly model?: string | null;
  readonly effort?: string | null;
  readonly budgetUsd?: number | null;
  readonly timeout?: string | null;
  readonly commit?: TemplateParams['commit'];
}

/** The agent of a run of a model, as asked — each `null` for its configured default (ADR-034). */
function agentOf(
  request: Omit<TemplateRunRequest, 'inputs'>,
): Pick<TemplateParams, 'engine' | 'model' | 'effort'> {
  return {
    engine: request.engine ?? null,
    model: request.model ?? null,
    effort: request.effort ?? null,
  };
}

/**
 * The models of the product (plan 34, B-27…B-29; proposal §9.10): the catalogue, a run of one by
 * its form, and "Customise". A run of a model runs in a workflow of the user's that the screens never
 * list — one per model, a version per text it ran (D-75) —, so the admission, its trigger key and the
 * remediations treat it as any run. Customising writes a workflow of the user's, inactive, with the
 * keys of the model put in the words the person reads (D-76).
 */
export class WorkflowTemplates {
  constructor(
    private readonly workflows: WorkflowRepository,
    private readonly runs: WorkflowRunRepository,
    private readonly validator: WorkflowValidator,
    private readonly definitions: WorkflowDefinitions,
    private readonly admission: WorkflowAdmission,
    private readonly installation: WorkflowInstallation,
    private readonly workspaces: WorkflowWorkspaces,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly trail: WorkflowTrail | null = null,
  ) {}

  /** The three models, with what the default engine lets them do (S-167). */
  catalogue(engine: string | null = null): readonly TemplateView[] {
    const capabilities = this.capabilitiesOf(engine);
    return [...WORKFLOW_TEMPLATES.values()].map((template) => ({
      id: template.id,
      titleKey: template.titleKey,
      descriptionKey: template.descriptionKey,
      inputs: template.inputs,
      available: capabilities?.structuredOutput === true,
      budgetRequired: capabilities?.cost === 'usd',
    }));
  }

  /**
   * A run of the model [id] (S-168): `202` with it — the same run again for a request repeated with
   * its [key] (S-173).
   *
   * @throws {WorkflowTemplateUnknownError} no such model (S-169)
   * @throws {EngineCapabilityUnavailableError} the engine has no structured output (S-166)
   * @throws {WorkflowFolderNotAllowedError} the folder is not under an allowed root (S-172)
   * @throws {WorkflowInputsInvalidError} a field out of its bounds (S-170, S-171, S-172)
   */
  async start(
    userId: string,
    id: string,
    request: TemplateRunRequest,
    key: string | null,
    from: 'web' | 'mobile',
  ): Promise<ManualRunStarted> {
    const template = this.templateOf(id);
    const params = await this.paramsOf(userId, request);
    const definition = await this.checked(template.text(params), userId);
    const inputs = checkedInputs(definition.inputs, resolvedPaths(template, request));
    const workflow = await this.carrier(userId, template, template.text(params));
    const eventId = key === null ? this.ids.next() : `template:${key}`;
    // A request repeated with its key: the run it started, before any limit looks at it (S-173).
    const known =
      key === null ? null : await this.runs.runOfKey({ workflowId: workflow.id, eventId });
    if (known !== null) {
      return { runId: known, held: false };
    }
    const outcome = await this.admission.admit(
      {
        workflowId: workflow.id,
        userId,
        name: template.titleKey,
        versionId: workflow.latest.id,
        version: workflow.latest.number,
        definition,
      },
      {
        on: 'manual',
        eventId,
        userId,
        depth: 0,
        data: { inputs, startedBy: userId, from, at: this.clock.now().toISOString(), template: id },
      },
      { by: userId, from, inputs },
    );
    const started = answer(workflow.id, outcome);
    await this.trail?.record({
      userId,
      kind: 'workflow.triggered',
      subjectId: workflow.id,
      subjectLabel: template.titleKey,
      details: { from, runId: started.runId, held: started.held, template: id },
      at: this.clock.now(),
    });
    return started;
  }

  /**
   * A workflow of the user's from the model [id] (S-174…S-176): inactive, its keys in the words of
   * [texts] — the client's translations, in the person's language —, a name of its own (S-175).
   */
  async customize(
    userId: string,
    id: string,
    request: Omit<TemplateRunRequest, 'inputs'>,
    texts: Readonly<Record<string, string>>,
  ): Promise<StoredWorkflow> {
    const template = this.templateOf(id);
    const params = await this.paramsOf(userId, request);
    const said = template
      .text(params)
      .replace(/workflow\.template\.[A-Za-z.]+/g, (found) => texts[found] ?? found);
    const name = await this.freeName(userId, texts[template.titleKey] ?? template.titleKey);
    const named = said.replace(/^name: .*$/m, `name: ${JSON.stringify(name)}`);
    return this.definitions.create(userId, named, 'template');
  }

  private templateOf(id: string): WorkflowTemplate {
    const template = WORKFLOW_TEMPLATES.get(id as WorkflowTemplate['id']);
    if (template === undefined) {
      throw new WorkflowTemplateUnknownError(id);
    }
    return template;
  }

  private capabilitiesOf(engine: string | null) {
    return this.installation.engines().get(engine ?? this.installation.defaultEngine());
  }

  /** The fields of the form, checked against the installation (S-166, S-170…S-172). */
  private async paramsOf(
    userId: string,
    request: Omit<TemplateRunRequest, 'inputs'>,
  ): Promise<TemplateParams> {
    const named = request.engine ?? this.installation.defaultEngine();
    const capabilities = this.installation.engines().get(named);
    if (capabilities?.structuredOutput !== true) {
      throw new EngineCapabilityUnavailableError(named, 'structuredOutput');
    }
    if (!(await this.workspaces.allowed(request.workspace, userId))) {
      throw new WorkflowFolderNotAllowedError(request.workspace);
    }
    return {
      workspace: request.workspace,
      autonomy: request.autonomy,
      budgetUsd: this.budgetOf(request.budgetUsd ?? null),
      timeout: this.timeoutOf(request.timeout ?? null),
      ...agentOf(request),
      commit: request.commit ?? 'perItem',
    };
  }

  /** The budget, when the form says one: within the ceiling (S-170, S-171, D-84). */
  private budgetOf(budget: number | null): number | null {
    const ceiling = this.installation.ceilings.maxCostUsd;
    if (budget === null) {
      return null;
    }
    if (!(budget > 0) || (ceiling !== null && budget > ceiling)) {
      throw new WorkflowInputsInvalidError([
        { field: 'budgetUsd', rule: budget > 0 ? 'aboveCeiling' : 'positive' },
      ]);
    }
    return budget;
  }

  /** The longest the run may take, when the form says it: within the installation's ceiling (S-171). */
  private timeoutOf(timeout: string | null): string | null {
    if (timeout === null) {
      return null;
    }
    const ms = parseDuration(timeout);
    const ceiling = this.installation.ceilings.timeoutMs;
    if (ms === null || (ceiling !== null && ms > ceiling)) {
      throw new WorkflowInputsInvalidError([
        { field: 'timeout', rule: ms === null ? 'duration' : 'aboveCeiling' },
      ]);
    }
    return timeout;
  }

  /** The definition of a model's text — valid by construction; a model that is not is a bug. */
  private async checked(text: string, userId: string): Promise<WorkflowDefinition> {
    // Every model passes the validation, in every profile — a test of each build says so (S-162).
    return (await this.validator.check(text, userId)).definition as WorkflowDefinition;
  }

  /** The workflow that carries the runs of [template] for [userId], at the version of [text]. */
  private async carrier(
    userId: string,
    template: WorkflowTemplate,
    text: string,
  ): Promise<StoredWorkflow> {
    const check = await this.validator.check(text, userId);
    const version = versionDraft(this.ids.next(), text, check, {
      origin: 'template',
      fileName: null,
      at: this.clock.now(),
      userId,
    });
    const found = await this.workflows.findTemplate(userId, template.id);
    if (found === null) {
      return this.workflows.create(
        { id: this.ids.next(), userId, name: template.titleKey, template: template.id },
        version,
      );
    }
    // With no version expected, saving never meets another first: it writes, or keeps the same.
    const saved = await this.workflows.saveVersion(found.id, null, template.titleKey, version);
    return (saved as { readonly workflow: StoredWorkflow }).workflow;
  }

  /** [name], or with a number after it when the user has one called so (S-175). */
  private async freeName(userId: string, name: string): Promise<string> {
    const taken = new Set((await this.workflows.list(userId)).map((workflow) => workflow.name));
    let candidate = name;
    for (let n = 2; taken.has(candidate); n += 1) {
      candidate = `${name} (${String(n)})`;
    }
    return candidate;
  }
}

/** The inputs of a run, a path one resolved inside the folder of the run — never outside it (S-172). */
function resolvedPaths(
  template: WorkflowTemplate,
  request: TemplateRunRequest,
): Readonly<Record<string, unknown>> {
  const inputs: Record<string, unknown> = { ...request.inputs };
  for (const input of template.inputs.filter((candidate) => candidate.type === 'path')) {
    const raw = inputs[input.name];
    if (typeof raw !== 'string') {
      continue;
    }
    const resolved = path.resolve(request.workspace, raw);
    if (resolved !== request.workspace && !resolved.startsWith(`${request.workspace}/`)) {
      throw new WorkflowInputsInvalidError([{ field: input.name, rule: 'outsideWorkspace' }]);
    }
    inputs[input.name] = resolved;
  }
  return inputs;
}
