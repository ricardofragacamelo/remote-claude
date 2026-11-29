import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Eye, Pencil } from 'lucide-react';

import { RowMenu } from '@/shared/components/RowMenu';
import { render } from '../../../support/render';

describe('the ⋯ of a row — plans 16 and 17', () => {
  it('runs an available action, refuses one that is not, and gives the focus back to itself', async () => {
    const open = vi.fn();
    const user = userEvent.setup();
    render(
      <RowMenu
        label="Actions of alpha"
        actions={[
          { id: 'open', labelKey: 'usage.row.detail', icon: Eye, available: () => true, run: open },
          {
            id: 'edit',
            labelKey: 'usage.row.openFolder',
            icon: Pencil,
            available: () => false,
            run: vi.fn(),
          },
        ]}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Actions of alpha' });

    await user.click(trigger);
    expect(
      screen.getByRole('menuitem', { name: 'Open the folder in the workbench' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('menuitem', { name: 'See the detail' }));

    expect(open).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
  });
});
