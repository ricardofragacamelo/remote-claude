import type { ConnectionRegistry } from '@infra/websocket/connection-registry';
import { ConnectionRelease } from './connection-release';

/**
 * A socket that goes takes its subscriptions of one kind with it: `releaseAll` lets go of the
 * connection's, and `released` hears how many there were when there was any.
 */
export class SubscriptionRelease extends ConnectionRelease {
  constructor(
    registry: ConnectionRegistry,
    private readonly releaseAll: (connectionId: string) => number,
    private readonly released: (connectionId: string, count: number) => void,
  ) {
    super(registry);
  }

  protected release(connectionId: string): Promise<void> {
    const count = this.releaseAll(connectionId);

    if (count > 0) {
      this.released(connectionId, count);
    }
    return Promise.resolve();
  }
}
