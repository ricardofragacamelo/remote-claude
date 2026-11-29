import { expect } from '@playwright/test';

import { callApi } from './api';
import type { AuthenticatedUser } from './auth';
import { environment } from './environment';
import type { MarketplaceRepository } from './environment';

/**
 * The marketplace of an e2e run, from the suite's side — plan 29, B-10, B-11.
 *
 * `run-e2e-local` writes two local repositories before the backend comes up
 * (`scripts/lib/e2e-marketplace.mjs`), declares the first in the run's allowlist, and says in
 * `e2e/.env` where the second is and at which commit the catalogue fixes it. Nothing here reaches
 * the network.
 */

/** The name the run's allowlist declares the marketplace under. */
export const MARKETPLACE = 'e2e-market';

/**
 * What `e2e/.env` says of the second repository.
 *
 * @throws {Error} when the run did not write it — the suite was started without the script
 */
export function externalRepository(): MarketplaceRepository {
  if (environment.marketplace === null) {
    throw new Error('e2e/.env says nothing of the run marketplace — run `pnpm test:e2e`');
  }
  return environment.marketplace;
}

/**
 * Removes every plugin [user] installed from the run's marketplace — so each test starts with none,
 * whatever the one before it left.
 */
export async function withoutMarketplacePlugins(user: AuthenticatedUser): Promise<void> {
  const listed = await callApi(user, '/engines/claude/plugins');
  expect(listed.status).toBe(200);
  const { plugins } = (await listed.json()) as {
    plugins: readonly { id: string; marketplace: string | null }[];
  };

  for (const plugin of plugins.filter((each) => each.marketplace === MARKETPLACE)) {
    const removed = await callApi(user, `/engines/claude/plugins/${plugin.id}`, {
      method: 'DELETE',
    });
    expect([204, 404]).toContain(removed.status);
  }
}
