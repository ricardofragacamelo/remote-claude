import type { CommandRules } from './ports/command-rules.port';
import type { WorkflowRunRepository } from './ports/workflow-run.repository';
import type { RunCommands } from './run-commands';

/** The rules a verification granted for its run only, from what its entries kept. */
function duringRunRules(outputs: readonly (Readonly<Record<string, unknown>> | null)[]): string[] {
  const ids: string[] = [];
  for (const output of outputs) {
    const rule = output?.['rule'] as { ids?: unknown; duringRun?: unknown } | undefined;
    if (rule?.duringRun === true && Array.isArray(rule.ids)) {
      ids.push(...rule.ids.filter((id): id is string => typeof id === 'string'));
    }
  }
  return [...new Set(ids)];
}

/**
 * What a run leaves behind when it ends — succeeded, failed or stopped (plan 34, B-10, B-11): the
 * command still running is killed (S-45), and the rules granted "during the run" are taken back
 * (S-51, D-12). Once each: a run that ends twice finds nothing the second time.
 */
export class VerificationRelease {
  constructor(
    private readonly runs: WorkflowRunRepository,
    private readonly rules: CommandRules,
    private readonly commands: RunCommands,
  ) {}

  async ended(runId: string): Promise<number> {
    this.commands.abort(runId);
    const run = await this.runs.read(runId, null);
    if (run === null) {
      return 0;
    }
    const ids = duringRunRules(
      run.steps.filter((entry) => entry.action === 'verify').map((entry) => entry.output),
    );
    await this.rules.revoke(run.userId, ids);
    return ids.length;
  }
}
