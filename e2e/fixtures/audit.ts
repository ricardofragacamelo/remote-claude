import type { Locator, Page } from '@playwright/test';

/**
 * The trail explained, as a person reaches into it (plan 14): a row of the list opened beside it, and
 * the rule its story leads to.
 */

/** Opens a row of the list beside it, and follows its story to the rule that answered. */
export async function openTheRuleOf(
  page: Page,
  row: Locator,
  labels: { readonly detail: string; readonly openRule: string },
): Promise<void> {
  await row.locator('[data-audit-row]').first().click();
  await page
    .getByRole('complementary', { name: labels.detail })
    .getByRole('button', { name: labels.openRule })
    .click();
}
