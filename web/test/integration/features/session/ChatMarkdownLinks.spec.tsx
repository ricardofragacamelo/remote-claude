import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import * as editorFeature from '@/features/editor';
import ChatMarkdown from '@/features/session/components/conversation/ChatMarkdown';
import { render } from '../../../support/render';
import { fakeSearchApi, refusal } from '../../../support/search-api';

const FOLDER = '/srv/projects/sgi-pd';
const NESTED = 'sgi-api/api/src/main/resources/application-local.yml';

function aFile(path: string) {
  return { path, kind: 'file' as const, positions: [] };
}

let openFile: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  openFile = vi.spyOn(editorFeature, 'openFile').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ChatMarkdown — a name of a file opens it wherever in the folder it is (B-16)', () => {
  it('opens a bare name in inline code at the file deep in the folder', async () => {
    fakeSearchApi({ locate: () => ({ entries: [aFile(NESTED)], truncated: null }) });
    render(<ChatMarkdown source="Now `application-local.yml` is its own file." folder={FOLDER} />);

    await userEvent.click(await screen.findByRole('button', { name: 'application-local.yml' }));

    await waitFor(() => {
      expect(openFile).toHaveBeenCalledWith(FOLDER, NESTED, {});
    });
  });

  it('opens a markdown link written from a module, at its line', async () => {
    fakeSearchApi({ locate: () => ({ entries: [aFile('api/src/app.ts')], truncated: null }) });
    render(<ChatMarkdown source="See [the app](src/app.ts:7)." folder={FOLDER} />);

    await userEvent.click(await screen.findByRole('link', { name: 'the app' }));

    await waitFor(() => {
      expect(openFile).toHaveBeenCalledWith(FOLDER, 'api/src/app.ts', { line: 7 });
    });
  });

  it('opens a name of the prose that is a path from the root as it is', async () => {
    fakeSearchApi({
      locate: () => ({ entries: [aFile('docs/README.md'), aFile('README.md')], truncated: null }),
    });
    render(<ChatMarkdown source="Read README.md first." folder={FOLDER} />);

    await userEvent.click(await screen.findByRole('link', { name: 'README.md' }));

    await waitFor(() => {
      expect(openFile).toHaveBeenCalledWith(FOLDER, 'README.md', {});
    });
  });

  it('opens the path as written when the locator refuses — the editor says it is not there', async () => {
    fakeSearchApi({ locate: () => refusal('FOLDER_NOT_FOUND', 'errors.folder.notFound') });
    render(<ChatMarkdown source="`gone.ts`" folder={FOLDER} />);

    await userEvent.click(await screen.findByRole('button', { name: 'gone.ts' }));

    await waitFor(() => {
      expect(openFile).toHaveBeenCalledWith(FOLDER, 'gone.ts', {});
    });
  });
});
