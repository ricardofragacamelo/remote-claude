import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

/**
 * What only a browser that lays pages out can judge — the checks the specs of the screens share:
 * axe on the stylesheet that ships, and a page that never scrolls sideways on a phone.
 */

/** What a scenario of a screen names for these checks: the phone, the themes and axe's rule sets. */
export interface ScreenChecks {
  readonly phoneViewport: { readonly width: number; readonly height: number };
  readonly themes: readonly ('light' | 'dark')[];
  readonly tags: readonly string[];
}

/**
 * Opens the screen's help by its icon and waits for `drawer` with every part of it — what the screen
 * is, down to its shortcuts.
 */
export async function helpByItsIcon(page: Page, drawer: Locator): Promise<void> {
  await page.getByRole('button', { name: 'Help for this screen' }).click();
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('heading', { name: 'What this screen is' })).toBeVisible();
  await expect(drawer.getByRole('heading', { name: 'Shortcuts' })).toBeVisible();
}

/** The part of a Web Animation this file reads — the e2e project compiles without the DOM types. */
interface Moving {
  readonly effect: { getComputedTiming(): { endTime?: number | string } } | null;
  readonly finished: Promise<unknown>;
}

/** How long a page is given for what is moving to come to rest before axe reads it. */
const SETTLE_TIMEOUT_MS = 5_000;

/**
 * Waits for every transition and animation that has an end — a theme changing colour, a toast
 * fading in, a sheet sliding — to reach it. Axe reads the colours of the instant it runs, and one
 * caught mid-way judges a blend no person ever rests on: a button half-way from the light theme to
 * the dark one failed at 2.6:1 (plan 17, cycle 10), a toast mid fade at 3.46:1 (cycle 9). What
 * never ends — a spinner, a pulsing skeleton — is not waited for, and the wait is bounded.
 */
async function settled(page: Page): Promise<void> {
  await page.locator('html').evaluate(async (html, timeoutMs) => {
    const document = html.ownerDocument as unknown as { getAnimations(): Moving[] };
    const ending = document
      .getAnimations()
      .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
      .map((animation) => animation.finished.then(() => undefined).catch(() => undefined));
    await Promise.race([
      Promise.all(ending),
      new Promise((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  }, SETTLE_TIMEOUT_MS);
}

/**
 * What axe finds on the page once what moves has come to rest, one line per violation and node —
 * empty when none.
 *
 * @param tags the rule sets of the scenario (`wcag2a`, `wcag2aa`…)
 */
export async function violationsOn(page: Page, tags: readonly string[]): Promise<string[]> {
  await settled(page);
  const results = await new AxeBuilder({ page }).withTags([...tags]).analyze();

  return results.violations.flatMap((violation) =>
    violation.nodes.map(
      (node) => `${violation.id}: ${node.target.join(' ')} — ${node.failureSummary ?? ''}`,
    ),
  );
}

/**
 * Whether the whole page scrolls up and down — what no screen may make it do (web/03 · A página nunca
 * rola): a screen scrolls in a box of its own, never the page, or a second scrollbar shows up.
 */
export function scrollsTheWholePage(page: Page): Promise<boolean> {
  return page.locator('html').evaluate((html) => html.scrollHeight > html.clientHeight);
}

/**
 * What reaches past the bottom of the page, the first few — tag, class and how far —, so a page that
 * scrolls says why, not only that it does.
 */
export function tallerThanThePage(page: Page): Promise<string[]> {
  return page.locator('body').evaluate((body) => {
    const view = body.ownerDocument.defaultView;
    const bottom = body.ownerDocument.documentElement.clientHeight;
    return [...body.querySelectorAll('*')]
      .filter((element) => element.getBoundingClientRect().bottom > bottom + 1)
      .filter((element) => {
        const parent = (element as unknown as { offsetParent: unknown }).offsetParent;
        return parent === null || parent === body;
      })
      .slice(0, 8)
      .map((element) => {
        const position = view?.getComputedStyle(element).position ?? '';
        const reach = Math.round(element.getBoundingClientRect().bottom - bottom);
        return `${element.tagName.toLowerCase()}.${String(element.getAttribute('class'))} (${position}) +${String(reach)}px`;
      });
  });
}

/**
 * Opens every accordion of the screen — a button that controls a region and pops nothing up —, the
 * state where a screen is tallest and a second scrollbar shows up.
 */
export async function openEveryAccordion(page: Page): Promise<void> {
  const closed = page.locator(
    'main button[aria-expanded="false"][aria-controls]:not([aria-haspopup]):not([role="dialog"] *)',
  );
  const count = Math.min(await closed.count(), 60);
  // From the last to the first: one opened above never moves the ones still to open.
  for (let index = count - 1; index >= 0; index -= 1) {
    const button = closed.nth(index);
    if (!(await button.isVisible())) continue;
    await button.click();
    // A button that controls a sheet rather than a region opened one: close it and go on.
    if (await page.getByRole('dialog').first().isVisible()) {
      await page.keyboard.press('Escape');
    }
  }
}

/** Whether the page scrolls sideways — what a phone must never do. */
export function scrollsSideways(page: Page): Promise<boolean> {
  return page.locator('html').evaluate((html) => html.scrollWidth > html.clientWidth);
}

/**
 * What sticks out past the right edge of the page, the outermost of each — tag, accessible name or
 * text, and how far — so a page that scrolls sideways says where, not only that it does.
 */
export function widerThanThePage(page: Page): Promise<string[]> {
  return page.locator('body').evaluate((body) => {
    const view = body.ownerDocument.defaultView;
    const edge = body.ownerDocument.documentElement.clientWidth;
    const every = [...body.querySelectorAll('*')];
    // Clipped by a box of its own that scrolls or hides what overflows, and stays on the page: that
    // box scrolls, never the page.
    const clipped = (element: (typeof every)[number]): boolean => {
      for (let box = element.parentElement; box !== null; box = box.parentElement) {
        const overflow = view?.getComputedStyle(box).overflowX ?? 'visible';
        if (overflow !== 'visible' && box.getBoundingClientRect().right <= edge + 0.5) {
          return true;
        }
      }
      return false;
    };
    const out = every.filter(
      (element) => element.getBoundingClientRect().right > edge + 0.5 && !clipped(element),
    );

    return out
      .filter((element) => !out.includes(element.parentElement ?? body))
      .map((element) => {
        const name = element.getAttribute('aria-label') ?? (element.textContent ?? '').trim();
        const past = Math.round(element.getBoundingClientRect().right - edge);
        return `${element.tagName.toLowerCase()} “${name.slice(0, 60)}” — ${String(past)} px past the edge`;
      });
  });
}
