import { WorkflowRunImportedError } from '../errors/workflow-run-imported.error';

/**
 * Whether a run takes a control (plan 33, D-23) — the one place the domain says it: a run that came
 * in a package is history, and never runs here, whatever state it had at the origin. Every control,
 * remediation, limit and answer of a run asks it first.
 *
 * @throws {WorkflowRunImportedError} an imported run
 */
export function assertControllable(run: {
  readonly id: string;
  readonly origin: 'native' | 'imported';
}): void {
  if (run.origin === 'imported') {
    throw new WorkflowRunImportedError(run.id);
  }
}
