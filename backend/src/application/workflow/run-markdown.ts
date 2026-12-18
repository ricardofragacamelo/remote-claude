import type { DecisionDesk } from './ports/decision-desk.port';
import type { RunReportRenderer } from './ports/run-exchange.port';
import type { WorkflowRepository } from './ports/workflow.repository';
import type { StoredRun } from './ports/workflow-run.repository';
import { toRunRecord } from './run-record';

/**
 * The Markdown of a run as it is now (plan 33, B-08) — what an `email.send` with `includeContent`
 * puts in its body and attaches (plan 37, B-06, D-08): the record the Text tab shows, read with its
 * decisions and the hash of its version, rendered in the run's language.
 */
export class RunMarkdown {
  constructor(
    private readonly workflows: WorkflowRepository,
    private readonly desk: DecisionDesk,
    private readonly report: RunReportRenderer,
  ) {}

  async of(run: StoredRun, language: string, now: Date): Promise<string> {
    const [version, decisions] = await Promise.all([
      this.workflows.versionById(run.versionId),
      this.desk.read(
        run.userId,
        run.decisions.map((link) => link.decisionId),
      ),
    ]);
    const record = toRunRecord({ run, hash: version?.contentHash ?? '', decisions }, now);
    return this.report.render(record, language, now);
  }
}
