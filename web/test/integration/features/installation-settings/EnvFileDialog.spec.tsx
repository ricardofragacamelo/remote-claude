import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { focusManager } from '@tanstack/react-query';
import { axe } from 'jest-axe';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ENV_FILE_NAME } from '@/features/installation-settings/hooks/useEnvFile';
import {
  COST,
  DATABASE_URL,
  fakeInstallationSettingsApi,
  savedFiles,
  stored,
  theView,
} from '../../../support/installation-settings';
import { mountSection, nameOf, titleOf } from '../../../support/installation-settings-screen';
import { translator } from '../../../support/render';

const t = translator('en');

/** Opens the preview of the file, and gives back the dialog and the text it previews. */
async function openFile(user: Awaited<ReturnType<typeof mountSection>>) {
  await user.click(screen.getByRole('button', { name: t('installationSettings.envFile.open') }));
  const dialog = await screen.findByRole('dialog', {
    name: t('installationSettings.envFile.title'),
  });
  const preview = within(dialog).getByRole('textbox', {
    name: t('installationSettings.envFile.previewLabel'),
  }) as HTMLTextAreaElement;
  return { dialog, preview };
}

describe('the environment file — S-111…S-122', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'clipboard');
    focusManager.setFocused(undefined);
  });

  it('previews every variable in the groups of the list, its friendly name as a comment — S-111', async () => {
    fakeInstallationSettingsApi(theView());
    const user = await mountSection();

    const { dialog, preview } = await openFile(user);
    const text = preview.value;

    expect(preview).toHaveAttribute('readonly');
    expect(dialog).toHaveTextContent(t('installationSettings.envFile.description'));
    expect(dialog).toHaveTextContent(t('installationSettings.envFile.secretsTitle'));
    expect(dialog).toHaveTextContent(t('installationSettings.envFile.secrets'));
    expect(dialog).toHaveTextContent(
      t('installationSettings.envFile.lines', { count: text.split('\n').length - 1 }),
    );
    const titles = text.split('\n').filter((line) => line.startsWith('# --- '));
    expect(titles).toEqual(
      [
        'workflows',
        'sessions',
        'openidConnect',
        'logsAndDiagnostics',
        'postgresql',
        'permission',
      ].map((id) => `# --- ${titleOf(id)} ---`),
    );
    for (const setting of theView().settings) {
      expect(text, setting.key).toContain(`# ${nameOf(setting.id)}\n`);
    }
    expect(text).toContain(`# ${nameOf('workflowMaxCostUsd')}\nRC_WORKFLOW_MAX_COST_USD=5\n`);
    expect(text).toContain('OIDC_AUDIENCE=other-audience\n');
    expect(text).toContain(
      `# ${t('installationSettings.envFile.fromCommandLine')}\nRC_PERMISSION_TIMEOUT_MS=60000\n`,
    );
    expect(text).toContain(
      `# ${t('installationSettings.envFile.secretFill')}\n${DATABASE_URL.key}=\n`,
    );
    expect(text).toContain(
      `# ${t('installationSettings.envFile.codeDefault')}\n# LOG_LEVEL=info\n`,
    );
  });

  it('saves the preview under a name the browser keeps, and says to rename it to .env — S-118', async () => {
    fakeInstallationSettingsApi(theView());
    const saved = savedFiles();
    const user = await mountSection();
    const { dialog, preview } = await openFile(user);

    expect(dialog).toHaveTextContent(
      t('installationSettings.envFile.fileName', { name: ENV_FILE_NAME }),
    );
    expect(t('installationSettings.envFile.fileName', { name: ENV_FILE_NAME })).toContain('.env');

    await user.click(
      within(dialog).getByRole('button', { name: t('installationSettings.envFile.save') }),
    );

    expect(saved.names).toEqual(['remote-claude.env']);
    expect(saved.types).toEqual(['application/octet-stream']);
    const text = await saved.texts[0];
    expect(text).toBe(preview.value);
    expect(text).not.toContain('\r');
  });

  it('copies the preview and says so — S-119', async () => {
    fakeInstallationSettingsApi(theView());
    const user = await mountSection();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { dialog, preview } = await openFile(user);

    await user.click(
      within(dialog).getByRole('button', { name: t('installationSettings.envFile.copy') }),
    );

    expect(
      await within(dialog).findByRole('button', { name: t('installationSettings.envFile.copied') }),
    ).toBeVisible();
    expect(writeText).toHaveBeenCalledWith(preview.value);
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });

  it('says when the browser refused the clipboard — S-119', async () => {
    fakeInstallationSettingsApi(theView());
    const user = await mountSection();
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { dialog } = await openFile(user);

    await user.click(
      within(dialog).getByRole('button', { name: t('installationSettings.envFile.copy') }),
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      t('installationSettings.envFile.copyFailed'),
    );
  });

  it('is the same file for whoever is not an operator — S-120', async () => {
    fakeInstallationSettingsApi(theView());
    let user = await mountSection();
    const asOperator = (await openFile(user)).preview.value;
    await user.click(screen.getByRole('button', { name: t('installationSettings.envFile.close') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    cleanup();
    vi.restoreAllMocks();

    const server = fakeInstallationSettingsApi(theView({ canEdit: false }));
    user = await mountSection();
    const { preview } = await openFile(user);

    expect(preview.value).toBe(asOperator);
    expect(server.changes()).toEqual([]);
  });

  it('follows the list read again while it is open — S-122', async () => {
    const server = fakeInstallationSettingsApi(theView());
    const user = await mountSection();
    const { preview } = await openFile(user);
    expect(preview.value).toContain('RC_WORKFLOW_MAX_COST_USD=5\n');

    // A change stored elsewhere, read again when the window comes back to the front.
    server.replace(stored(COST, '42'));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => {
      expect(preview.value).toContain('RC_WORKFLOW_MAX_COST_USD=42\n');
    });
    expect(server.reads()).toBe(2);
  });

  it('closes with Esc', async () => {
    fakeInstallationSettingsApi(theView());
    const user = await mountSection();
    await openFile(user);

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('closes, and has no accessibility violation open — S-107', async () => {
    fakeInstallationSettingsApi(theView());
    const user = await mountSection();
    const { dialog } = await openFile(user);

    expect(await axe(dialog)).toHaveNoViolations();

    await user.click(
      within(dialog).getByRole('button', { name: t('installationSettings.envFile.close') }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
