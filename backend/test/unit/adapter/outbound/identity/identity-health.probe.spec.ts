import { describe, expect, it } from 'vitest';

import { AcceptedIssuers } from '@adapter/outbound/identity/accepted-issuers';
import { DiscoveryIdentityProbe } from '@adapter/outbound/identity/identity-health.probe';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { FakeIdentityProvider, ISSUER } from '../../../../support/identity/fake-oidc';
import { StubFetch } from '../../../../support/identity/stub-fetch';

const WELL_KNOWN = `${ISSUER}/.well-known/openid-configuration`;

describe('the identity provider, asked by the health — plan 18, B-25', () => {
  it('says whether the primary issuer answers now, and logs the question in debug — S-97', async () => {
    const provider = await FakeIdentityProvider.create();
    const http = new StubFetch()
      .on(WELL_KNOWN, { body: provider.discoveryDocument() })
      .on(WELL_KNOWN, { status: 500 });
    const logger = new RecordingLogger();
    const probe = new DiscoveryIdentityProbe(
      new AcceptedIssuers([ISSUER], new FixedClock(new Date()), http.fetch),
      logger.logger,
    );

    expect(await probe.probe()).toEqual({ reachable: true, issuer: ISSUER, keysAgeMs: null });
    expect(await probe.probe()).toMatchObject({ reachable: false });
    expect(logger.withOp('identity.discovery')).toMatchObject([
      { level: 'debug', reachable: true },
      { level: 'debug', reachable: false },
    ]);
  });
});
