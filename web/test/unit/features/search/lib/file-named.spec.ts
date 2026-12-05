import { describe, expect, it } from 'vitest';

import { fileNamed } from '@/features/search/lib/file-named';

function aFile(path: string) {
  return { path, kind: 'file' as const, positions: [] };
}

describe('fileNamed — the file of the folder a name of a text is', () => {
  it('is the path itself when the folder has it', () => {
    expect(fileNamed('README.md', [aFile('docs/README.md'), aFile('README.md')])).toBe('README.md');
  });

  it('finds a bare name wherever in the folder the file is', () => {
    expect(
      fileNamed('application-local.yml', [
        aFile('sgi-api/api/src/main/resources/application-local.yml'),
      ]),
    ).toBe('sgi-api/api/src/main/resources/application-local.yml');
  });

  it('finds a path written from a module deeper down', () => {
    expect(fileNamed('src/main/app.ts', [aFile('api/src/main/app.ts')])).toBe(
      'api/src/main/app.ts',
    );
  });

  it('matches whole segments only — `my-application.yml` is not `application.yml`', () => {
    expect(fileNamed('application.yml', [aFile('api/my-application.yml')])).toBeNull();
  });

  it('keeps the locator’s own order among several files of the same name', () => {
    expect(fileNamed('index.ts', [aFile('web/index.ts'), aFile('backend/index.ts')])).toBe(
      'web/index.ts',
    );
  });

  it('never answers a directory', () => {
    expect(fileNamed('app.ts', [{ path: 'src/app.ts', kind: 'dir', positions: [] }])).toBeNull();
  });

  it('is null when the locator found nothing', () => {
    expect(fileNamed('app.ts', [])).toBeNull();
  });
});
