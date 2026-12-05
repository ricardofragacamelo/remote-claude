import { PermissionRequest } from '@domain/permission';
import type { SessionId } from '@domain/session';
import type { Clock } from '@domain/shared';
import type { PermissionRegistry } from './permission-registry';
import type { PermissionSettlement } from './settle-permission';

/**
 * A session ended with questions still open.
 *
 * Every one of them is settled as a refusal, because that is what actually happened: the loop they
 * were blocking is gone, and nobody is going to answer. Leaving them pending would leave rows in
 * the history claiming a person is still deciding, and a registry that grows by one entry per
 * session that ever ran.
 *
 * It is the same refusal the deadline gives — no, from nobody — and for the same reason.
 */
export class EndSessionPermissionsUseCase {
  constructor(
    private readonly registry: PermissionRegistry,
    private readonly settlement: PermissionSettlement,
    private readonly clock: Clock,
  ) {}

  async execute(sessionId: SessionId): Promise<void> {
    const pending = this.registry.forgetSession(sessionId);
    const at = this.clock.now();

    for (const request of pending) {
      // Announced, even though the session is closing: a client that still has the card on screen
      // has to be told it is over, and the terminal event of the session says nothing about which
      // question went unanswered.
      await this.settlement.settle(request, PermissionRequest.expiry(at), { announce: true });
    }
  }

  /**
   * The agent loop let go of **one** question while its session lives on — the turn was
   * interrupted, so the engine stopped waiting for the answer.
   *
   * Settled as the end of a session settles them, and for the same reason: nobody is going to
   * answer it. Left pending, its card would stay on every screen until the deadline and take an
   * answer that reaches no loop, while the session reads as waiting on a person.
   *
   * A request already settled, or never seen by this process, is left alone.
   */
  async abandon(requestId: string): Promise<void> {
    const request = this.registry.find(requestId);

    if (request === null || !request.isPending) {
      return;
    }

    await this.settlement.settle(request, PermissionRequest.expiry(this.clock.now()), {
      announce: true,
    });
  }
}
