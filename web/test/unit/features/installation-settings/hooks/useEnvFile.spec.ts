import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ENV_FILE_NAME, useEnvFile } from '@/features/installation-settings/hooks/useEnvFile';
import type {
  Setting,
  SettingsView,
  SettingTexts,
} from '@/features/installation-settings/types/installation-settings';
import { logger } from '@/shared/logging/logger';
import { aSetting, aView, savedFiles } from '../../../../support/installation-settings';
import { providers, translator } from '../../../../support/render';

const t = translator('en');

const view = aView([
  aSetting({ key: 'RC_COST', id: 'cost', storedValue: 'value-that-must-not-be-logged' }),
  aSetting({ key: 'RC_LEVEL', id: 'level', group: 'logs', environmentValue: 'debug' }),
]);

const textsOf = (setting: Setting): SettingTexts => ({
  name: `Name ${setting.id}`,
  help: '',
  impact: '',
});
const groupTitle = (group: { readonly id: string }): string => `Group ${group.id}`;

function fileOf(current: SettingsView | undefined) {
  return renderHook(
    ({ list }: { list: SettingsView | undefined }) => useEnvFile(list, textsOf, groupTitle),
    { initialProps: { list: current }, wrapper: providers('en') },
  );
}

describe('the environment file of the section — S-111…S-123', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('is empty before the list is read', () => {
    const { result } = fileOf(undefined);
    expect(result.current).toMatchObject({ open: false, content: '', lines: 0 });
  });

  it('is built from the list, with the header and the words in the language on screen — S-111', () => {
    const { result } = fileOf(view);
    const { content, lines } = result.current;

    expect(content.startsWith(`# ${t('installationSettings.envFile.headerTitle')}\n`)).toBe(true);
    expect(content).toContain(`# ${t('installationSettings.envFile.headerPrecedence')}`);
    expect(content).toContain(`# ${t('installationSettings.envFile.headerSecrets')}`);
    expect(content).toContain('# --- Group workflows ---');
    expect(content).toContain('# Name cost\nRC_COST=value-that-must-not-be-logged\n');
    expect(lines).toBe(content.split('\n').length - 1);
  });

  it('follows the list when it is read again — S-122', () => {
    const { result, rerender } = fileOf(view);
    const changed = aView([aSetting({ key: 'RC_COST', id: 'cost', storedValue: '42' })]);

    rerender({ list: changed });

    expect(result.current.content).toContain('RC_COST=42\n');
  });

  it('logs the opening with the count of variables, never a value — S-123', () => {
    const debug = vi.spyOn(logger, 'debug');
    const { result } = fileOf(view);

    act(() => {
      result.current.setOpen(true);
    });

    expect(result.current.open).toBe(true);
    expect(debug).toHaveBeenCalledWith(
      { op: 'installationSettings.envFile', variables: 2 },
      'environment file generated',
    );
    expect(JSON.stringify(debug.mock.calls)).not.toContain('value-that-must-not-be-logged');

    debug.mockClear();
    act(() => {
      result.current.setOpen(false);
    });
    expect(result.current.open).toBe(false);
    expect(debug).not.toHaveBeenCalled();
  });

  it('logs a count of none when opened with no list', () => {
    const debug = vi.spyOn(logger, 'debug');
    const { result } = fileOf(undefined);
    act(() => {
      result.current.setOpen(true);
    });
    expect(debug).toHaveBeenCalledWith(
      { op: 'installationSettings.envFile', variables: 0 },
      'environment file generated',
    );
  });

  it('saves the preview under a name the browser keeps, as bytes it does not rewrite — S-118', async () => {
    const saved = savedFiles();
    const { result } = fileOf(view);

    act(() => {
      result.current.save();
    });

    expect(saved.names).toEqual([ENV_FILE_NAME]);
    // A browser saves a name starting with a dot as `env.txt`: the dialog says to rename it.
    expect(ENV_FILE_NAME).toBe('remote-claude.env');
    expect(saved.types).toEqual(['application/octet-stream']);
    expect(await saved.texts[0]).toBe(result.current.content);
  });

  it('copies the preview, and says when the clipboard refused it — S-119', async () => {
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { result } = fileOf(view);

    act(() => {
      result.current.copy.copy();
    });
    await waitFor(() => {
      expect(result.current.copy.state).toBe('copied');
    });
    expect(writeText).toHaveBeenCalledWith(result.current.content);

    act(() => {
      result.current.copy.copy();
    });
    await waitFor(() => {
      expect(result.current.copy.state).toBe('failed');
    });
  });
});
