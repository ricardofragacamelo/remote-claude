import type { IdentityProbe } from '@application/diagnostics';
import type { Logger } from '@shared/logging/logger';
import type { AcceptedIssuers } from './accepted-issuers';

/**
 * Whether the identity provider answers now (plan 18, B-25, S-97): the primary issuer's discovery
 * asked afresh, and the age of its signing keys. Lives beside the rest of what knows OIDC; the health
 * reads it through the port and never learns what a discovery document is — nor the provider's name.
 */
export class DiscoveryIdentityProbe implements IdentityProbe {
  constructor(
    private readonly issuers: AcceptedIssuers,
    private readonly logger: Logger,
  ) {}

  async probe(): ReturnType<IdentityProbe['probe']> {
    const { issuer, discovery, jwks } = this.issuers.primary;
    const reachable = await discovery.reachable();

    this.logger.debug(
      { op: 'identity.discovery', layer: 'adapter', module: 'diagnostics', reachable },
      'the identity provider was asked for its discovery by the health check',
    );
    return { reachable, issuer, keysAgeMs: jwks.ageMs() };
  }
}
