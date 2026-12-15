import type { StoredVersion } from './ports/workflow.repository';
import type { WorkflowCheckResult, WorkflowValidator } from './validate-workflow';
import type { WorkflowGraphs, WorkflowGraphView } from './workflow-graphs';

/**
 * The graph of a text the editor checks, or of a version kept (plan 36, B-06): the answers of
 * `POST /workflows/validate`, `GET /workflows/:id` and `GET /workflows/:id/versions/:n` carry it as an
 * addition (R-09). A text that does not read as a workflow past the schema has none (D-20).
 */
export class WorkflowDrawings {
  constructor(
    private readonly validator: WorkflowValidator,
    private readonly graphs: WorkflowGraphs,
  ) {}

  /** The graph of a text just checked, with the errors the check found on its nodes. */
  ofCheck(check: WorkflowCheckResult): WorkflowGraphView | null {
    if (check.span === null) {
      return null;
    }
    if (check.definition !== null && check.raw !== null) {
      return this.graphs.of({
        definition: check.definition,
        raw: check.raw,
        span: check.span,
        issues: check.errors,
      });
    }
    // A text that does not pass the schema is drawn by its sketch, its errors on its nodes (plan 39, D-08).
    const sketch = check.sketch ?? null;
    return sketch === null
      ? null
      : { ...this.graphs.of({ ...sketch, span: check.span, issues: check.errors }), sketch: true };
  }

  /** The graph of a version kept, with the errors found when it was saved. */
  ofVersion(version: Pick<StoredVersion, 'source' | 'errors'>): WorkflowGraphView | null {
    const read = this.validator.read(version.source);
    if (read === null) {
      return null;
    }
    const view = this.graphs.of({ ...read, issues: version.errors });
    return read.sketch === true ? { ...view, sketch: true } : view;
  }
}
