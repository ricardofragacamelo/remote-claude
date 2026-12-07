import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { ExportToDialog } from '@/features/workflow/components/ExportToDialog';
import {
  aRefusal,
  aWorkflowsBackend,
  FOLDER,
  inFlight,
} from '../../../support/workflow-definitions';
import { render, translator } from '../../../support/render';

const t = translator('en');

const ROUTE = '/workflows/wf-1/export-to';

/** The save of `review` into a folder, with its folder already chosen unless [chosen] is false. */
async function open(chosen = true, locale: 'en' | 'pt-BR' = 'en') {
  const backend = aWorkflowsBackend();
  const onClose = vi.fn();
  const user = userEvent.setup();
  render(<ExportToDialog workflowId="wf-1" name="review" onClose={onClose} />, locale);
  const folder = screen.getByRole('combobox');
  await within(folder).findByRole('option', { name: FOLDER });
  if (chosen) {
    await user.selectOptions(folder, FOLDER);
  }
  return { backend, onClose, user, folder };
}

/** The first write answered with `409 FILE_EXISTS` carrying [params], the next ones written. */
function existsOnce(backend: ReturnType<typeof aWorkflowsBackend>, params = {}): void {
  let refused = false;
  backend.answer('post', ROUTE, () => {
    if (refused) {
      return Promise.resolve({ path: 'review.yaml', etag: 'etag-2' });
    }
    refused = true;
    return Promise.reject(aRefusal('FILE_EXISTS', 'workflow.error.fileExists', params));
  });
}

const button = (key: string) => screen.getByRole('button', { name: t(key) });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a workflow saved into a folder — plan 32, F7', () => {
  it('names the file after the workflow, wants a folder, and writes it', async () => {
    const { backend, onClose, user, folder } = await open(false);

    const path = screen.getByRole('textbox', { name: t('workflow.exportTo.path') });
    expect(path).toHaveValue('review.yaml');
    expect(button('workflow.exportTo.confirm')).toBeDisabled();
    await user.selectOptions(folder, FOLDER);
    await user.clear(path);
    await user.type(path, 'flows/review.yaml');
    await user.click(button('workflow.exportTo.confirm'));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(backend.bodies('post', ROUTE)).toEqual([
      { workspace: FOLDER, path: 'flows/review.yaml' },
    ]);
  });

  it('offers to replace a file already there, with the version it found', async () => {
    const { backend, onClose, user } = await open();
    existsOnce(backend, { currentEtag: 'etag-1' });

    await user.click(button('workflow.exportTo.confirm'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('workflow.exportTo.exists'));
    expect(screen.queryByRole('button', { name: t('workflow.exportTo.confirm') })).toBeNull();
    await user.click(button('workflow.exportTo.replace'));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(backend.bodies('post', ROUTE)).toEqual([
      { workspace: FOLDER, path: 'review.yaml' },
      { workspace: FOLDER, path: 'review.yaml', ifMatch: 'etag-1' },
    ]);
  });

  it('replaces nothing once the folder was taken back, and sends the empty version it was told', async () => {
    const { backend, user, folder } = await open();
    existsOnce(backend);
    await user.click(button('workflow.exportTo.confirm'));
    await screen.findByRole('alert');

    await user.selectOptions(folder, '');
    await user.click(button('workflow.exportTo.replace'));
    expect(backend.bodies('post', ROUTE)).toHaveLength(1);

    await user.selectOptions(folder, FOLDER);
    await user.click(button('workflow.exportTo.replace'));
    await waitFor(() => {
      expect(backend.bodies('post', ROUTE)[1]).toEqual({
        workspace: FOLDER,
        path: 'review.yaml',
        ifMatch: '',
      });
    });
  });

  it('says what else the server refused, and holds the write while it is sent', async () => {
    const { backend, onClose, user } = await open();
    backend.answer('post', ROUTE, () =>
      Promise.reject(aRefusal('NETWORK_UNREACHABLE', 'common.error.offline')),
    );
    await user.click(button('workflow.exportTo.confirm'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('common.error.offline'));

    backend.answer('post', ROUTE, inFlight());
    await user.click(button('workflow.exportTo.confirm'));
    await waitFor(() => {
      expect(button('workflow.exportTo.confirm')).toBeDisabled();
    });
    await user.click(button('workflow.exportTo.cancel'));
    expect(onClose).toHaveBeenCalled();
  });

  it('speaks Portuguese, and passes axe — S-194', async () => {
    const pt = translator('pt-BR');
    await open(true, 'pt-BR');

    expect(
      screen.getByRole('dialog', { name: pt('workflow.exportTo.title', { name: 'review' }) }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: pt('workflow.exportTo.confirm') })).toBeEnabled();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
