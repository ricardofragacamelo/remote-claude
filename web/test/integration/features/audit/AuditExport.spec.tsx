import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AuditExportButton } from '@/features/audit';
import { executeCommand } from '@/features/commands';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import * as download from '@/shared/lib/download';
import { EMPTY_SUMMARY } from '../../../support/audit-trail';
import { render, translator } from '../../../support/render';

const t = translator('en');

function serveSummary(total: number) {
  vi.spyOn(api, 'get').mockResolvedValue({ ...EMPTY_SUMMARY, total });
}

async function openDialog(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: t('audit.export.open') }));
  return screen.findByRole('dialog', { name: t('audit.export.title') });
}

/** Exporting the trail, from its screen — plan 14, B-32, S-135. */
describe('exporting the trail', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('says how many invocations the file will have, and saves it in the format chosen — S-135', async () => {
    serveSummary(3);
    const bytes = vi.spyOn(api, 'bytes').mockResolvedValue({
      status: 200,
      blob: new Blob(['{}\n']),
      header: (name) =>
        name === 'content-disposition' ? 'attachment; filename="audit-trail.jsonl"' : null,
    });
    const save = vi.spyOn(download, 'saveFile').mockImplementation(() => undefined);
    const user = userEvent.setup();
    render(<AuditExportButton search={{ kind: 'shell' }} />);

    const dialog = await openDialog(user);
    expect(await within(dialog).findByText(t('audit.export.count', { count: 3 }))).toBeVisible();
    await user.click(within(dialog).getByRole('radio', { name: t('audit.export.jsonl') }));
    await user.click(within(dialog).getByRole('button', { name: t('audit.export.confirm') }));

    expect(
      await within(dialog).findByText(t('audit.export.saved', { name: 'audit-trail.jsonl' })),
    ).toBeVisible();
    expect(bytes).toHaveBeenCalledWith('/audit/export?kind=shell&format=jsonl');
    expect(save).toHaveBeenCalledWith(expect.any(Blob), 'audit-trail.jsonl');
  });

  it('past the ceiling, suggests narrowing the filter instead of exporting — S-135', async () => {
    serveSummary(10_001);
    const user = userEvent.setup();
    render(<AuditExportButton search={{}} />);

    const dialog = await openDialog(user);

    expect(
      await within(dialog).findByText(t('audit.export.tooMany', { count: 10_001, limit: 10_000 })),
    ).toBeVisible();
    expect(within(dialog).getByRole('button', { name: t('audit.export.confirm') })).toBeDisabled();
  });

  it('says why an export was refused; without a name, the file is named by its format', async () => {
    serveSummary(1);
    vi.spyOn(api, 'bytes')
      .mockRejectedValueOnce(new AppError('INTERNAL_ERROR', 'audit.error.exportUnrecorded', 't'))
      .mockResolvedValueOnce({ status: 200, blob: new Blob(['a']), header: () => null });
    const save = vi.spyOn(download, 'saveFile').mockImplementation(() => undefined);
    const user = userEvent.setup();
    render(<AuditExportButton search={{}} />);

    const dialog = await openDialog(user);
    await within(dialog).findByText(t('audit.export.count', { count: 1 }));
    await user.click(within(dialog).getByRole('button', { name: t('audit.export.confirm') }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      t('audit.error.exportUnrecorded'),
    );
    await user.click(within(dialog).getByRole('button', { name: t('audit.export.confirm') }));

    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), 'audit-trail.csv'));
    await user.click(within(dialog).getByRole('button', { name: t('audit.export.close') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens from the palette too — B-34', async () => {
    serveSummary(2);
    render(<AuditExportButton search={{}} />);

    await act(async () => {
      await executeCommand('audit.export', t as never);
    });

    expect(await screen.findByRole('dialog', { name: t('audit.export.title') })).toBeVisible();
  });
});
