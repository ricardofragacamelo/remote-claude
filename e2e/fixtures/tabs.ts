import type { Browser, Page } from '@playwright/test';

/** Two tabs of the same person, each a context of its own — what two screens racing one another are. */
export interface TwoTabs {
  readonly first: Page;
  readonly second: Page;
  close(): Promise<void>;
}

/** Opens [TwoTabs] in [browser]; `close` ends both. */
export async function twoTabs(browser: Browser): Promise<TwoTabs> {
  const first = await (await browser.newContext()).newPage();
  const second = await (await browser.newContext()).newPage();
  return {
    first,
    second,
    close: async () => {
      await first.context().close();
      await second.context().close();
    },
  };
}
