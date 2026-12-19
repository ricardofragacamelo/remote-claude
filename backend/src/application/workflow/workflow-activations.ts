import type { WorkflowDefinitions } from './workflow-definitions.use-cases';
import type { ActivationPeriod, WorkflowRepository } from './ports/workflow.repository';

/** The history of activations of a workflow, the version on, and the one on before it (D-08). */
export interface ActivationHistory {
  readonly activations: readonly ActivationPeriod[];
  readonly active: number | null;
  readonly previous: number | null;
}

/**
 * "The previous version" (plan 42, D-08): the last version that was on before the one on now — the
 * newest period of another version. `null` with nothing on, and with no other version ever on (S-55).
 */
export function previousOf(
  periods: readonly ActivationPeriod[],
  active: number | null,
): number | null {
  if (active === null) {
    return null;
  }
  return periods.find((period) => period.version !== active)?.version ?? null;
}

/**
 * The history of activations of a workflow of the person's (plan 42, B-08): read from
 * `workflow_activations`, which every activation and deactivation writes (D-17). Going back has no
 * route of its own: it is the activation of always, with the previous version's hash, after its
 * review (R-03, S-56).
 *
 * @throws {WorkflowNotFoundError} not the person's
 */
export class WorkflowActivationHistory {
  constructor(
    private readonly definitions: WorkflowDefinitions,
    private readonly workflows: WorkflowRepository,
  ) {}

  async of(workflowId: string, userId: string): Promise<ActivationHistory> {
    const workflow = await this.definitions.read(workflowId, userId);
    const activations = await this.workflows.activations(workflowId);
    const active = workflow.active?.version ?? null;
    return { activations, active, previous: previousOf(activations, active) };
  }
}
