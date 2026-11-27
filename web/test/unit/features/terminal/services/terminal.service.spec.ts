import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  fetchProfiles,
  fetchTerminals,
  saveProfiles,
} from '@/features/terminal/services/terminal.service';
import { api } from '@/shared/api/api';

describe('the HTTP of the terminal — plan 12, B-16, B-21', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists a folder’s terminals by the search, and reads whether the sign-in is still recent', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({
      terminals: [
        {
          terminalId: 't1',
          folder: '/a b',
          profile: 'bash',
          shell: '/bin/bash',
          cols: 80,
          rows: 24,
          startedAt: 'x',
        },
      ],
      enabled: true,
      stepUp: { satisfiedUntil: '2026-11-26T12:00:10.000Z' },
      limits: { maxPerUser: 4, maxConcurrent: 16 },
    });

    const listing = await fetchTerminals('/a b', () => Date.parse('2026-11-26T12:00:00.000Z'));

    expect(get).toHaveBeenCalledWith('/terminals?folder=%2Fa+b');
    expect(listing).toMatchObject({
      enabled: true,
      stepUpUntil: '2026-11-26T12:00:10.000Z',
      maxPerUser: 4,
      maxConcurrent: 16,
    });
    expect(listing.terminals[0]?.terminalId).toBe('t1');
  });

  it('reads a sign-in with no instant, or one past it, as not recent', async () => {
    vi.spyOn(api, 'get')
      .mockResolvedValueOnce({
        terminals: [],
        enabled: false,
        stepUp: { satisfiedUntil: null },
        limits: { maxPerUser: 1, maxConcurrent: 1 },
      })
      .mockResolvedValueOnce({
        terminals: [],
        enabled: true,
        stepUp: { satisfiedUntil: '2000-01-01T00:00:00.000Z' },
        limits: { maxPerUser: 1, maxConcurrent: 1 },
      });

    expect((await fetchTerminals('/a')).stepUpUntil).toBeNull();
    expect((await fetchTerminals('/a')).stepUpUntil).toBeNull();
  });

  it('reads and keeps the profiles', async () => {
    const payload = {
      profiles: [{ name: 'bash', path: '/bin/bash', args: ['-l'], source: 'account' }],
      defaultProfile: null,
      shellIntegration: true,
    };
    vi.spyOn(api, 'get').mockResolvedValue(payload);
    const put = vi.spyOn(api, 'put').mockResolvedValue(payload);
    const body = { custom: [], defaultProfile: null, shellIntegration: false };

    expect(await fetchProfiles()).toEqual(payload);
    expect(await saveProfiles(body)).toEqual(payload);
    expect(put).toHaveBeenCalledWith('/terminals/profiles', body);
  });
});
