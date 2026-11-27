import { act, screen } from '@testing-library/react';

import { KeepTerminalsAttached } from '@/features/terminal';
import { TerminalPanel } from '@/features/terminal/components/TerminalPanel';
import type { Locale } from '@/shared/i18n';
import { render } from '../../../support/render';
import { settle } from '../../../support/terminal';

export const A = '/srv/app';
export const B = '/srv/other';

/** The terminal tab of a folder, with what keeps its terminals attached, as the workbench mounts them. */
export function Panel({
  folder = A,
  panel = true,
}: {
  readonly folder?: string;
  readonly panel?: boolean;
}) {
  return (
    <>
      <KeepTerminalsAttached folder={folder} />
      {panel && <TerminalPanel folder={folder} />}
    </>
  );
}

/** Renders the panel of a folder and lets its first list answer. */
export async function showPanel(folder = A, locale: Locale = 'en') {
  const mounted = render(<Panel folder={folder} />, locale);
  await settle();
  return mounted;
}

/** The toolbar button of a name. */
export function tool(name: string): HTMLElement {
  return screen.getByRole('button', { name });
}

/** Clicks, inside `act`. */
export function click(element: HTMLElement): void {
  act(() => {
    element.click();
  });
}
