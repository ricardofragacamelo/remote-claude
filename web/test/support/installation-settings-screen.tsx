import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { InstallationSettingsSection } from '@/features/installation-settings';
import type { Locale } from '@/shared/i18n';
import { render, translator } from './render';

type Translate = ReturnType<typeof translator>;

const en = translator('en');

/** The friendly name of a core variable. */
export const nameOf = (id: string, tr: Translate = en): string => tr(`envVars.name.${id}`);

/** The title of a core group. */
export const titleOf = (id: string, tr: Translate = en): string => tr(`envVars.group.${id}`);

/** The button that opens and closes a group — its name starts with the group's title. */
export function group(id: string, tr: Translate = en): HTMLElement {
  const title = titleOf(id, tr);
  return screen.getByRole('button', { name: (name) => name.startsWith(title) });
}

/** The row of one variable, named by its friendly name. */
export function row(id: string, tr: Translate = en): HTMLElement {
  return screen.getByRole('listitem', { name: nameOf(id, tr) });
}

/** Every row on screen — the items a variable's name labels, not the lines of its details. */
export const rows = (): HTMLElement[] =>
  screen.queryAllByRole('heading', { level: 4 }).map((heading) => heading.closest('li')!);

/** The friendly names of the rows on screen, in order. */
export const rowNames = (): string[] =>
  screen.queryAllByRole('heading', { level: 4 }).map((heading) => heading.textContent ?? '');

/** The section, rendered and read — the API faked beforehand. */
export async function mountSection(
  locale: Locale = 'en',
): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  render(<InstallationSettingsSection />, locale);
  await screen.findByRole('searchbox');
  return user;
}
