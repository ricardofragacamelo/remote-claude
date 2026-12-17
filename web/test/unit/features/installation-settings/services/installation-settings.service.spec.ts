import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  changeInstallationSetting,
  fetchInstallationSettings,
  resetInstallationSetting,
} from '@/features/installation-settings/services/installation-settings.service';
import { api } from '@/shared/api/api';
import { aSetting, aView, refusal } from '../../../../support/installation-settings';

describe('the section as the backend has it — ADR-033', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads the whole list', async () => {
    const view = aView([aSetting()]);
    const request = vi.spyOn(api, 'request').mockResolvedValue(view);

    await expect(fetchInstallationSettings()).resolves.toBe(view);
    expect(request).toHaveBeenCalledWith('/installation-settings');
  });

  it('stores a value naming the revision it read, the key encoded', async () => {
    const answer = aSetting({ storedValue: 'x' });
    const request = vi.spyOn(api, 'request').mockResolvedValue(answer);

    await expect(changeInstallationSetting('A/B', 'x', '3')).resolves.toBe(answer);
    expect(request).toHaveBeenCalledWith('/installation-settings/A%2FB', {
      method: 'PUT',
      body: { value: 'x' },
      headers: { 'If-Match': '"3"' },
    });
  });

  it('restores the environment naming the revision it read', async () => {
    const answer = aSetting();
    const request = vi.spyOn(api, 'request').mockResolvedValue(answer);

    await expect(resetInstallationSetting('LOG_LEVEL', '0')).resolves.toBe(answer);
    expect(request).toHaveBeenCalledWith('/installation-settings/LOG_LEVEL', {
      method: 'DELETE',
      headers: { 'If-Match': '"0"' },
    });
  });

  it('hands a refusal over as it came', async () => {
    const refused = refusal('INSTALLATION_SETTING_CHANGED', 'installationSettings.error.changed');
    vi.spyOn(api, 'request').mockRejectedValue(refused);

    await expect(changeInstallationSetting('LOG_LEVEL', 'debug', '1')).rejects.toBe(refused);
  });
});
