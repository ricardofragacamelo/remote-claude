import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { UserId } from '@domain/auth';
import { EndTerminalsForUserUseCase } from '@application/terminal';
import { WORKSPACE_ALLOWLIST_RELOADED } from '@application/shared';
import type { WorkspaceAllowlistReloaded } from '@application/shared';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * A reload of the allowlist reaching open terminals — plan 12, D-08, B-11.
 *
 * Mirrors `AllowlistReloadListener` (plan 07): the reload is announced on the internal bus and
 * `terminal` hears it here, without `workspace` knowing who listens. Only `terminalUsersRemoved`
 * matters — a user added gets nothing to do here (S-07): the next `terminal.open` of theirs simply
 * passes the guard it used to fail.
 */
@Injectable()
export class TerminalAllowlistReloadListener {
  constructor(
    @Inject(EndTerminalsForUserUseCase) private readonly endForUser: EndTerminalsForUserUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @OnEvent(WORKSPACE_ALLOWLIST_RELOADED)
  revalidate(change: WorkspaceAllowlistReloaded): void {
    for (const sub of change.terminalUsersRemoved) {
      const ended = this.endForUser.execute(UserId.create(sub));

      if (ended > 0) {
        this.logger.info(
          { op: 'terminal.reload', layer: 'adapter', module: 'terminal', ended },
          'ended terminals of a user the reload revoked',
        );
      }
    }
  }
}
