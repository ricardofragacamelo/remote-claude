import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ProfilesEditor } from '@/features/terminal/components/ProfilesEditor';
import { AppError } from '@/shared/api/errors';
import { render, translator } from '../../../support/render';
import { fakeTerminalApi, someProfiles } from '../../../support/terminal';

const t = translator('en');

afterEach(() => {
  vi.restoreAllMocks();
});

function field(index: number, labelKey: string): HTMLElement {
  const row = screen.getAllByRole('group', { name: /^Profile \d+$/ })[index] as HTMLElement;
  return within(row).getByRole('textbox', { name: t(labelKey) });
}

describe('the shell profiles in Settings › Terminal — plan 12, B-21, D-13', () => {
  it('shows the machine’s profiles read only, and creates one of the person’s own', async () => {
    const user = userEvent.setup();
    const api = fakeTerminalApi({
      save: (body) => ({
        ...someProfiles(
          (body as { custom: { name: string; path: string; args: string[] }[] }).custom,
        ),
        defaultProfile: 'dev',
      }),
    });
    render(<ProfilesEditor />);

    const builtIn = await screen.findByRole('list', {
      name: t('terminal.settingsProfiles.builtIn'),
    });
    expect(within(builtIn).getByText('/usr/bin/zsh')).toBeVisible();
    expect(within(builtIn).getByText(t('terminal.profileSource.account'))).toBeVisible();
    expect(screen.getByText(t('terminal.settingsProfiles.none'))).toBeVisible();

    await user.click(screen.getByRole('button', { name: t('terminal.settingsProfiles.add') }));
    await user.type(field(0, 'terminal.settingsProfiles.name'), 'dev');
    await user.type(field(0, 'terminal.settingsProfiles.path'), '/bin/dev');
    await user.type(field(0, 'terminal.settingsProfiles.args'), '-l  -i');
    await user.selectOptions(
      screen.getByRole('combobox', { name: t('terminal.settingsProfiles.default') }),
      'dev',
    );
    await user.click(screen.getByRole('button', { name: t('terminal.settingsProfiles.save') }));

    expect(api.put).toHaveBeenCalledWith('/terminals/profiles', {
      custom: [{ name: 'dev', path: '/bin/dev', args: ['-l', '-i'] }],
      defaultProfile: 'dev',
      shellIntegration: true,
    });
    expect(await screen.findByText(t('terminal.settingsProfiles.saved'))).toBeVisible();
  });

  it('says what is wrong beside each field before asking the server', async () => {
    const user = userEvent.setup();
    const api = fakeTerminalApi();
    render(<ProfilesEditor />);

    await user.click(
      await screen.findByRole('button', { name: t('terminal.settingsProfiles.add') }),
    );
    await user.type(field(0, 'terminal.settingsProfiles.name'), 'bash');
    await user.type(field(0, 'terminal.settingsProfiles.path'), 'bin/x');
    await user.click(screen.getByRole('button', { name: t('terminal.settingsProfiles.save') }));

    expect(field(0, 'terminal.settingsProfiles.name')).toHaveAccessibleDescription(
      t('terminal.profileRule.duplicate'),
    );
    expect(field(0, 'terminal.settingsProfiles.path')).toHaveAccessibleDescription(
      t('terminal.profileRule.notAbsolute'),
    );
    expect(api.put).not.toHaveBeenCalled();
  });

  it('says what the server refused, field by field, and a refusal with no field as an error', async () => {
    const user = userEvent.setup();
    const answers = [
      new AppError('INVALID_INPUT', 'terminal.error.profileInvalid', 'tr', {}, [
        { field: 'custom[0].path', rule: 'notExecutable' },
        { field: 'custom[0].args[0]', rule: 'tooLong' },
      ]),
      new AppError('INTERNAL_ERROR', 'common.error.unexpected', 'tr-2'),
    ];
    fakeTerminalApi({
      profiles: () => someProfiles([{ name: 'dev', path: '/bin/dev', args: ['x'] }]),
      save: () => answers.shift(),
    });
    render(<ProfilesEditor />);

    await user.click(
      await screen.findByRole('button', { name: t('terminal.settingsProfiles.save') }),
    );
    expect(await screen.findByText(t('terminal.profileRule.notExecutable'))).toBeVisible();
    expect(field(0, 'terminal.settingsProfiles.args')).toHaveAccessibleDescription(
      t('terminal.profileRule.tooLong'),
    );

    await user.click(screen.getByRole('button', { name: t('terminal.settingsProfiles.save') }));
    expect(
      await screen.findByText(t('common.error.traceLabel', { traceId: 'tr-2' })),
    ).toBeVisible();
  });

  it('removes a profile of the person’s own', async () => {
    const user = userEvent.setup();
    const api = fakeTerminalApi({
      profiles: () => someProfiles([{ name: 'dev', path: '/bin/dev', args: [] }]),
    });
    render(<ProfilesEditor />);

    await user.click(
      await screen.findByRole('button', {
        name: t('terminal.settingsProfiles.remove', { name: 'dev' }),
      }),
    );
    await user.click(screen.getByRole('button', { name: t('terminal.settingsProfiles.save') }));

    expect(api.put).toHaveBeenCalledWith('/terminals/profiles', {
      custom: [],
      defaultProfile: null,
      shellIntegration: true,
    });
  });

  it('shows an error with a way to try again when the profiles cannot be read', async () => {
    const user = userEvent.setup();
    let fail = true;
    fakeTerminalApi({
      profiles: () =>
        fail ? new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 'tr-3') : someProfiles(),
    });
    render(<ProfilesEditor />);

    expect(await screen.findByText(t('common.error.offline'))).toBeVisible();
    fail = false;
    await user.click(screen.getByRole('button', { name: t('common.action.retry') }));
    expect(
      await screen.findByRole('list', { name: t('terminal.settingsProfiles.builtIn') }),
    ).toBeVisible();
  });

  it('edits one row of several, names a default that went, and says it is saving', async () => {
    const user = userEvent.setup();
    let release: (value: unknown) => void = () => undefined;
    const api = fakeTerminalApi({
      profiles: () => ({
        ...someProfiles([
          { name: 'one', path: '/bin/one', args: [] },
          { name: 'two', path: '/bin/two', args: [] },
        ]),
        defaultProfile: 'two',
      }),
      save: () => new Promise((resolve) => (release = resolve)),
    });
    render(<ProfilesEditor />);

    const name = await screen.findAllByRole('textbox', {
      name: t('terminal.settingsProfiles.name'),
    });
    await user.clear(name[1]!);
    await user.type(name[1]!, 'deux');
    await user.click(screen.getByRole('button', { name: t('terminal.settingsProfiles.save') }));
    const select = screen.getByRole('combobox', { name: t('terminal.settingsProfiles.default') });
    expect(select).toHaveAccessibleDescription(t('terminal.profileRule.unknown'));

    await user.selectOptions(select, '');
    await user.click(screen.getByRole('button', { name: t('terminal.settingsProfiles.save') }));
    expect(
      await screen.findByRole('button', { name: t('terminal.settings.saving') }),
    ).toBeDisabled();
    expect(api.put).toHaveBeenCalledWith('/terminals/profiles', {
      custom: [
        { name: 'one', path: '/bin/one', args: [] },
        { name: 'deux', path: '/bin/two', args: [] },
      ],
      defaultProfile: null,
      shellIntegration: true,
    });
    await act(async () => {
      release(someProfiles());
    });
  });
});
