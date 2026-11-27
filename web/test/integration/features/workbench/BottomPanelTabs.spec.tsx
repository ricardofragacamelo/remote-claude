import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { registerTerminal, unregisterTerminal } from '@/features/terminal/register';
import { BottomPanel } from '@/features/workbench/components/BottomPanel';
import { FolderShell, folderTabStore, panelTabs } from '@/features/workbench';
import type { FolderViewProps } from '@/features/workbench';
import { render } from '../../../support/render';
import { aViewport } from '../../../support/viewport';

const A = '/srv/projects/a';

function Named({ label }: { readonly label: string }) {
  return function Tab({ folder }: FolderViewProps): React.JSX.Element {
    const text = `${label} ${folder}`;
    return <p>{text}</p>;
  };
}

let stops: (() => void)[] = [];

beforeAll(() => {
  unregisterTerminal();
});

afterAll(() => {
  registerTerminal();
});

afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  vi.unstubAllGlobals();
});

describe('the tab of the bottom panel on screen — plan 12, B-18', () => {
  it('is the tab the folder tab picked, and the first one otherwise', async () => {
    const user = userEvent.setup();
    stops = [
      panelTabs.register({
        id: 'one',
        position: 1,
        labelKey: 'terminal.panel.label',
        component: Named({ label: 'one' }),
      }),
      panelTabs.register({
        id: 'two',
        position: 2,
        labelKey: 'terminal.output.label',
        component: Named({ label: 'two' }),
      }),
    ];
    render(<BottomPanel folder={A} />);
    expect(screen.getByText(`one ${A}`)).toBeVisible();

    await user.click(screen.getByRole('tab', { name: 'Output' }));
    expect(folderTabStore(A).getState().panelTab).toBe('two');
    expect(screen.getByText(`two ${A}`)).toBeVisible();

    act(() => {
      folderTabStore(A).getState().pickPanelTab('gone');
    });
    expect(screen.getByText(`one ${A}`)).toBeVisible();
  });

  it('takes the editor’s height when maximized, and gives it back — S-142', () => {
    aViewport('desktop');
    stops = [
      panelTabs.register({
        id: 'one',
        position: 1,
        labelKey: 'terminal.panel.label',
        component: Named({ label: 'one' }),
      }),
    ];
    act(() => {
      folderTabStore(A).getState().showPanel('one');
      folderTabStore(A).getState().setPanelMaximized(true);
    });
    render(<FolderShell folder={A} agent={null} agentName="agent" />);

    expect(screen.getByText(`one ${A}`)).toBeVisible();
    expect(screen.queryAllByRole('separator')).toHaveLength(2);

    act(() => {
      folderTabStore(A).getState().setPanelMaximized(false);
    });
    expect(screen.getByText(`one ${A}`)).toBeVisible();
    expect(screen.queryAllByRole('separator')).toHaveLength(3);
  });
});
