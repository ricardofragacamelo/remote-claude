import type { ResourceGauge } from '@application/diagnostics';
import type { FolderWatches } from '@application/files';
import type { TerminalAllowlistSource, TerminalRegistry } from '@application/terminal';

/**
 * `watchers` (plan 18, B-27, D-15): the folders the explorer of plan 07 watches, one watcher per real
 * folder. No ceiling for the whole installation — the one there is, is per connection.
 */
export class FolderWatchesGauge implements ResourceGauge {
  readonly id = 'watchers';
  readonly messageKey = 'diagnostics.check.watchers';

  constructor(private readonly watches: Pick<FolderWatches, 'openWatchers'>) {}

  available(): boolean {
    return true;
  }

  count(): number {
    return this.watches.openWatchers;
  }

  limit(): number | null {
    return null;
  }
}

/**
 * `terminals` (plan 12's, B-27, D-15): the terminals open against the installation's ceiling. The
 * terminal is off unless the allowlist opens it to somebody — and then the item is not there
 * (S-105).
 */
export class TerminalsGauge implements ResourceGauge {
  readonly id = 'terminals';
  readonly messageKey = 'diagnostics.check.terminals';
  readonly atLimit = { messageKey: 'diagnostics.check.terminalsAtLimit' };

  constructor(
    private readonly terminals: Pick<TerminalRegistry, 'countTotal' | 'ceiling'>,
    private readonly allowlist: Pick<TerminalAllowlistSource, 'anyTerminalUsers'>,
  ) {}

  available(): boolean {
    return this.allowlist.anyTerminalUsers();
  }

  count(): number {
    return this.terminals.countTotal;
  }

  limit(): number {
    return this.terminals.ceiling;
  }
}
