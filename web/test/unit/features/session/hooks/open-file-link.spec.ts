import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as editorFeature from '@/features/editor';
import * as searchFeature from '@/features/search';
import { openFileLink } from '@/features/session/hooks/open-file-link';
import { logger } from '@/shared/logging/logger';
import { refusal } from '../../../../support/search-api';

const FOLDER = '/srv/projects/a';

let openFile: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  openFile = vi.spyOn(editorFeature, 'openFile').mockImplementation(() => undefined);
  vi.spyOn(editorFeature, 'openAndRecentFiles').mockReturnValue(['README.md']);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('openFileLink — a name of the answer opens its file, wherever in the folder it is', () => {
  it('opens the file the locator found, at the line, preferring the tab’s own files', async () => {
    const findFile = vi
      .spyOn(searchFeature, 'findFile')
      .mockResolvedValue('api/src/main/resources/application-local.yml');

    await openFileLink(FOLDER, { path: 'application-local.yml', line: 12 });

    expect(findFile).toHaveBeenCalledWith(FOLDER, 'application-local.yml', ['README.md']);
    expect(openFile).toHaveBeenCalledWith(FOLDER, 'api/src/main/resources/application-local.yml', {
      line: 12,
    });
  });

  it('opens the path as written when no file of the folder has the name', async () => {
    vi.spyOn(searchFeature, 'findFile').mockResolvedValue(null);

    await openFileLink(FOLDER, { path: 'gone.ts', line: null });

    expect(openFile).toHaveBeenCalledWith(FOLDER, 'gone.ts', {});
  });

  it('opens the path as written, and says why, when the locator cannot answer', async () => {
    vi.spyOn(searchFeature, 'findFile').mockRejectedValue(
      refusal('FOLDER_NOT_FOUND', 'errors.folder.notFound'),
    );
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);

    await openFileLink(FOLDER, { path: 'src/app.ts', line: 3 });

    expect(openFile).toHaveBeenCalledWith(FOLDER, 'src/app.ts', { line: 3 });
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ op: 'session.openFileLink', path: 'src/app.ts' }),
      expect.any(String),
    );
  });

  it('opens the same file again on a second click — the editor brings its tab to the front', async () => {
    vi.spyOn(searchFeature, 'findFile').mockResolvedValue('api/app.ts');

    await Promise.all([
      openFileLink(FOLDER, { path: 'app.ts', line: null }),
      openFileLink(FOLDER, { path: 'app.ts', line: null }),
    ]);

    expect(openFile).toHaveBeenCalledTimes(2);
    expect(openFile).toHaveBeenNthCalledWith(2, FOLDER, 'api/app.ts', {});
  });
});
