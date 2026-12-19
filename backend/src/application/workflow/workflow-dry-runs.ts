import { conditionSummary, dryRun, scalarOf, WorkflowInvalidError } from '@domain/workflow';
import type {
  DryRunRequest,
  DryRunResult,
  PatternMatcher,
  WorkflowDefinition,
} from '@domain/workflow';
import type { WorkflowDefinitions } from './workflow-definitions.use-cases';
import type { WorkflowInstallation } from './ports/workflow-installation.port';
import type { WorkflowValidator } from './validate-workflow';
import { checkedInputs } from './workflow-runs.use-cases';

/** The most steps a dry-run goes through before it gives up (S-103) — far past any real flow. */
export const DRY_RUN_STEP_LIMIT = 2_000;

/** An answer of an earlier request: a branch, or a value typed for a reference (plan 42, D-02). */
export interface DryRunChoice {
  readonly key: string;
  readonly branch?: number | undefined;
  readonly value?: string | undefined;
}

/**
 * What a dry-run is asked for: the text, saved or not (D-13), or a version; the inputs; the answers;
 * and — plan 42, D-01 — the step it begins at and the steps that fail.
 */
export interface DryRunAsk {
  readonly yaml: string | null;
  readonly version: number | null;
  readonly inputs: Readonly<Record<string, unknown>>;
  readonly choices: readonly DryRunChoice[];
  readonly firstBranch: boolean;
  readonly from: string | null;
  readonly failures: readonly string[];
}

/** The request of the domain's dry-run for [ask] over [definition]'s inputs. */
export function dryRunRequestOf(
  ask: Omit<DryRunAsk, 'yaml' | 'version'>,
  definition: WorkflowDefinition,
  matcher: PatternMatcher,
): DryRunRequest {
  const branches = ask.choices.filter((choice) => choice.branch !== undefined);
  const values = ask.choices.filter((choice) => choice.value !== undefined);
  return {
    inputs: checkedInputs(definition.inputs, ask.inputs),
    choices: new Map(branches.map((choice) => [choice.key, choice.branch as number])),
    values: new Map(values.map((choice) => [choice.key, scalarOf(choice.value as string)])),
    firstBranch: ask.firstBranch,
    from: ask.from,
    failures: new Set(ask.failures),
    stepLimit: DRY_RUN_STEP_LIMIT,
    matcher,
    summary: conditionSummary,
  };
}

/**
 * The dry-run of a workflow of the person's (plan 36, B-20; proposal §16.2): the text asked — the one
 * on the editor, saved or not (D-13), or a version, or else the latest — read as a definition, the
 * inputs checked against the ones it declares (S-104), and the flow walked with **no** port of effect:
 * no session, no notice, no run, no trail, nothing counted against `maxRunsPerHour` (S-97).
 *
 * @throws {WorkflowNotFoundError} not the person's, or no such version
 * @throws {WorkflowInvalidError} the text does not read as a workflow — there is no flow to walk
 * @throws {WorkflowInputsInvalidError} inputs that do not match the ones declared, in `details[]`
 * @throws {WorkflowDryRunStepLimitError} past the ceiling of steps (S-103)
 */
export class WorkflowDryRuns {
  constructor(
    private readonly definitions: WorkflowDefinitions,
    private readonly validator: WorkflowValidator,
    private readonly installation: WorkflowInstallation,
  ) {}

  async run(workflowId: string, userId: string, ask: DryRunAsk): Promise<DryRunResult> {
    const workflow = await this.definitions.read(workflowId, userId);
    const version =
      ask.version === null
        ? workflow.latest
        : await this.definitions.version(workflowId, userId, ask.version);
    const read = this.validator.read(ask.yaml ?? version.source);
    if (read === null) {
      throw new WorkflowInvalidError(workflowId, version.number, 1);
    }
    return dryRun(
      read.definition,
      dryRunRequestOf(ask, read.definition, this.installation.matcher),
    );
  }
}
