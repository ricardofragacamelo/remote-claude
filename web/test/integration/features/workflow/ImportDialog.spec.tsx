import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { ImportDialog } from '@/features/workflow/components/ImportDialog';
import {
  aCheck,
  anIssue,
  aPreviewFile,
  aRefusal,
  aWorkflowsBackend,
  FOLDER,
  inFlight,
} from '../../../support/workflow-definitions';
import { render, translator } from '../../../support/render';

const t = translator('en');

const PREVIEW = '/workflows/import?preview=true';
const IMPORT = '/workflows/import';

const WORKFLOWS = [
  { id: 'wf-1', name: 'review' },
  { id: 'wf-2', name: 'deploy' },
];

/** The import, opened on [initial], with a preview of two files waiting at the backend. */
function open(initial?: 'paste' | 'upload' | 'folder', locale: 'en' | 'pt-BR' = 'en') {
  const backend = aWorkflowsBackend({
    preview: {
      files: [
        aPreviewFile('review.yaml', {
          suggested: { workflowId: 'wf-1', name: 'review' },
          sameAsLatest: true,
          check: aCheck({ warnings: [anIssue(), anIssue({ path: 'on' })] }),
        }),
        aPreviewFile('broken.yaml', {
          name: null,
          check: aCheck({ valid: false, errors: [anIssue()] }),
        }),
      ],
    },
  });
  const onClose = vi.fn();
  render(
    <ImportDialog
      workflows={WORKFLOWS}
      {...(initial === undefined ? {} : { initial })}
      onClose={onClose}
    />,
    locale,
  );
  return { backend, onClose, user: userEvent.setup() };
}

const button = (key: string) => screen.getByRole('button', { name: t(key) });

/** Pastes [text] into the text of the paste tab. */
async function paste(user: ReturnType<typeof userEvent.setup>, text: string): Promise<void> {
  await user.click(screen.getByRole('textbox', { name: t('workflow.import.text') }));
  await user.paste(text);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the import of workflows — plan 32, F7', () => {
  it('previews a pasted text without saving it, then imports it where it was told — S-191', async () => {
    const { backend, onClose, user } = open();

    expect(button('workflow.import.preview')).toBeDisabled();
    await paste(user, '   ');
    expect(button('workflow.import.preview')).toBeDisabled();
    await paste(user, 'name: review');
    expect(button('workflow.import.confirm')).toBeDisabled();
    await user.click(button('workflow.import.preview'));

    const files = await screen.findByRole('list', { name: t('workflow.import.files') });
    const [first, second] = within(files).getAllByRole('listitem');
    expect(first).toHaveTextContent(
      t('workflow.import.fileName', { file: 'review.yaml', name: 'review' }),
    );
    expect(first).toHaveTextContent(
      `${t('workflow.import.valid')} · ${t('workflow.import.warnings', { count: 2 })} · ${t('workflow.import.same')}`,
    );
    expect(within(first!).getByRole('combobox')).toHaveValue('wf-1');
    expect(second).toHaveTextContent(t('workflow.import.invalid', { count: 1 }));
    expect(within(second!).getByRole('combobox')).toHaveValue('new');
    expect(backend.bodies('post', IMPORT)).toEqual([]);
    expect(backend.bodies('post', PREVIEW)).toEqual([{ yaml: '   name: review', targets: {} }]);

    await user.selectOptions(within(first!).getByRole('combobox'), 'new');
    await user.selectOptions(within(second!).getByRole('combobox'), 'wf-2');
    await user.click(button('workflow.import.confirm'));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(backend.bodies('post', IMPORT)).toEqual([
      { yaml: '   name: review', targets: { 'review.yaml': 'new', 'broken.yaml': 'wf-2' } },
    ]);
  });

  it('previews an uploaded file as a form, and wants one chosen — S-191', async () => {
    const { backend, user } = open('upload');
    const input = screen.getByLabelText(t('workflow.import.file'));
    expect(button('workflow.import.preview')).toBeDisabled();

    await user.upload(input, new File(['zip'], 'flows.zip', { type: 'application/zip' }));
    await user.click(button('workflow.import.preview'));
    await screen.findByRole('list', { name: t('workflow.import.files') });

    const [form] = backend.bodies('upload', PREVIEW) as FormData[];
    expect((form?.get('file') as File).name).toBe('flows.zip');
    expect(form?.get('targets')).toBe('{}');

    await user.upload(input, []);
    expect(button('workflow.import.preview')).toBeDisabled();
  });

  it('previews a file of an allowed folder, once both are given — S-191', async () => {
    const { backend, user } = open('folder');

    expect(button('workflow.import.preview')).toBeDisabled();
    const folder = screen.getByRole('combobox', { name: t('workflow.import.workspace') });
    await within(folder).findByRole('option', { name: FOLDER });
    await user.selectOptions(folder, FOLDER);
    expect(button('workflow.import.preview')).toBeDisabled();
    await user.type(
      screen.getByRole('textbox', { name: t('workflow.import.path') }),
      ' flows/review.yaml ',
    );
    await user.click(button('workflow.import.preview'));

    await screen.findByRole('list', { name: t('workflow.import.files') });
    expect(backend.bodies('post', PREVIEW)).toEqual([
      { workspace: FOLDER, path: 'flows/review.yaml', targets: {} },
    ]);
  });

  it('keeps what was chosen when switching tabs, and holds the preview while it is asked', async () => {
    const { backend, user } = open();
    backend.answer('post', PREVIEW, inFlight());
    await paste(user, 'name: review');

    await user.click(screen.getByRole('tab', { name: t('workflow.import.folder') }));
    expect(button('workflow.import.preview')).toBeDisabled();
    await user.click(screen.getByRole('tab', { name: t('workflow.import.paste') }));
    expect(screen.getByRole('textbox', { name: t('workflow.import.text') })).toHaveValue(
      'name: review',
    );

    await user.click(button('workflow.import.preview'));
    await waitFor(() => {
      expect(button('workflow.import.preview')).toBeDisabled();
    });
  });

  it('says what the preview was refused for, keeping the text — S-192', async () => {
    const { backend, user } = open();
    backend.answer('post', PREVIEW, () =>
      Promise.reject(aRefusal('WORKFLOW_IMPORT_MEDIA_TYPE', 'workflow.error.importMediaType')),
    );
    await paste(user, 'not a workflow');
    await user.click(button('workflow.import.preview'));

    expect(await screen.findByRole('alert')).toHaveTextContent(t('workflow.error.importMediaType'));
    expect(screen.getByRole('textbox', { name: t('workflow.import.text') })).toHaveValue(
      'not a workflow',
    );
  });

  it('says what the import was refused for, keeping the destinations, and stays open — S-192', async () => {
    const { backend, onClose, user } = open();
    backend.answer('post', IMPORT, () =>
      Promise.reject(aRefusal('WORKFLOW_IMPORT_UNSUPPORTED', 'workflow.error.importUnsupported')),
    );
    await paste(user, 'name: review');
    await user.click(button('workflow.import.preview'));
    const files = await screen.findByRole('list', { name: t('workflow.import.files') });
    await user.selectOptions(within(files).getAllByRole('combobox')[0]!, 'wf-2');
    await user.click(button('workflow.import.confirm'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflow.error.importUnsupported'),
    );
    expect(within(files).getAllByRole('combobox')[0]).toHaveValue('wf-2');
    expect(onClose).not.toHaveBeenCalled();
    await user.click(button('workflow.import.cancel'));
    expect(onClose).toHaveBeenCalled();
  });

  it('speaks Portuguese, and passes axe — S-194', async () => {
    const pt = translator('pt-BR');
    const { user } = open('paste', 'pt-BR');

    expect(screen.getByRole('dialog', { name: pt('workflow.import.title') })).toBeVisible();
    expect(screen.getByRole('tab', { name: pt('workflow.import.upload') })).toBeVisible();
    await user.click(screen.getByRole('textbox', { name: pt('workflow.import.text') }));
    await user.paste('name: review');
    await user.click(screen.getByRole('button', { name: pt('workflow.import.preview') }));
    expect(await screen.findByRole('list', { name: pt('workflow.import.files') })).toBeVisible();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
