import { afterEach, describe, expect, it, vi } from 'vitest';

import { findFile } from '@/features/search/hooks/find-file';
import { fakeSearchApi, refusal } from '../../../../support/search-api';

const FOLDER = '/srv/projects/a';

function aFile(path: string) {
  return { path, kind: 'file' as const, positions: [] };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('findFile — where in the folder the file a text names is', () => {
  it('asks the locator for the name, with the tab’s preferred files, and answers what it found', async () => {
    const { get } = fakeSearchApi({
      locate: () => ({ entries: [aFile('api/src/application-local.yml')], truncated: null }),
    });

    await expect(findFile(FOLDER, 'application-local.yml', ['README.md'])).resolves.toBe(
      'api/src/application-local.yml',
    );

    expect(get).toHaveBeenCalledTimes(1);
    const asked = new URLSearchParams(String(get.mock.calls[0]?.[0]).split('?')[1]);
    expect(asked.get('folder')).toBe(FOLDER);
    expect(asked.get('query')).toBe('application-local.yml');
    expect(asked.get('kinds')).toBe('file');
    expect(asked.getAll('prefer')).toEqual(['README.md']);
    expect(asked.get('includeIgnored')).toBeNull();
  });

  it('asks again among the ignored files only when the rest has no such file', async () => {
    const { get } = fakeSearchApi({
      locate: (asked) => ({
        entries: asked.get('includeIgnored') === 'true' ? [aFile('build/out/.env')] : [],
        truncated: null,
      }),
    });

    await expect(findFile(FOLDER, '.env', [])).resolves.toBe('build/out/.env');
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('is null when no file of the folder has the name, ignored or not', async () => {
    const { get } = fakeSearchApi({
      locate: () => ({ entries: [aFile('api/my-app.ts')], truncated: null }),
    });

    await expect(findFile(FOLDER, 'app.ts', [])).resolves.toBeNull();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('lets a refusal of the locator through, for the caller to decide', async () => {
    fakeSearchApi({ locate: () => refusal('FOLDER_NOT_FOUND', 'errors.folder.notFound') });

    await expect(findFile(FOLDER, 'app.ts', [])).rejects.toMatchObject({
      code: 'FOLDER_NOT_FOUND',
    });
  });
});
