import { projectedView } from './decision-view';
import type { DecisionChannel } from '@domain/decision';
import type { DecisionEvents } from './ports/decision-events.port';
import type { PendingPermission } from './ports/pending-permissions.port';

/** How a pending request ended, as the projection reads it. */
export interface ProjectedSettling {
  /** A person answered — from any screen. */
  readonly byPerson: boolean;
  readonly at: Date;
  readonly from: DecisionChannel | null;
  readonly deviceId: string | null;
}

/**
 * The pending requests of the sessions, told to the screens that follow the box (B-07): a request
 * asked becomes `decision.opened`; answered by a person, `decision.answered`; refused by its deadline
 * or closed with its session, `decision.superseded`. Nothing is written and no push goes out — the
 * permission push stays the only one (D-13).
 */
export class ProjectPermissionsUseCase {
  constructor(private readonly events: DecisionEvents) {}

  requested(request: PendingPermission): void {
    this.events.opened(projectedView(request));
  }

  settled(request: PendingPermission, settling: ProjectedSettling): void {
    if (settling.byPerson) {
      this.events.answered(
        projectedView(request, {
          status: 'answered',
          at: settling.at,
          from: settling.from,
          deviceId: settling.deviceId,
        }),
      );
      return;
    }

    this.events.superseded(
      projectedView(request, { status: 'superseded', at: settling.at, from: null, deviceId: null }),
    );
  }
}
