import { describe, expect, it } from 'vitest';

import { findLinks, insideFolder, isSafeUrl, resolvePath } from '@/features/terminal/lib/links';

const context = { folder: '/srv/app', cwd: '/srv/app/packages/web', editor: true };

describe('the links of a terminal line — plan 12, B-19', () => {
  it('makes an http and an https address a link, without the punctuation after it — S-145', () => {
    const links = findLinks('see https://example.com/a?b=1, and (http://x.dev).', context);

    expect(links.map((link) => link.target)).toEqual([
      { kind: 'url', url: 'https://example.com/a?b=1' },
      { kind: 'url', url: 'http://x.dev' },
    ]);
    expect(links[0]).toMatchObject({ start: 5, end: 29 });
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<b>x</b>',
    'file:///etc/passwd',
    'ftp://x.dev/a',
  ])('never makes %s a link — S-145', (text) => {
    expect(findLinks(`open ${text}`, context).filter((link) => link.target.kind === 'url')).toEqual(
      [],
    );
  });

  it('checks the address again at the click', () => {
    expect(isSafeUrl('https://example.com')).toBe(true);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('not a url')).toBe(false);
  });

  it('opens a path:line:column relative to the shell directory inside the folder — S-146', () => {
    const [link] = findLinks('src/x.ts:12:3 error TS2322', context);

    expect(link).toEqual({
      start: 1,
      end: 13,
      target: { kind: 'file', path: 'packages/web/src/x.ts', line: 12, column: 3 },
    });
    expect(findLinks('at ../api/main.ts:4', context)[0]?.target).toEqual({
      kind: 'file',
      path: 'packages/api/main.ts',
      line: 4,
      column: 1,
    });
  });

  it('leaves a path outside the open folder as text — S-146', () => {
    expect(findLinks('/etc/hosts.txt:1', context)).toEqual([]);
    expect(findLinks('../../../../etc/x.conf:2:1', context)).toEqual([]);
  });

  it('makes no path a link without an editor to open it in', () => {
    expect(findLinks('src/x.ts:1', { ...context, editor: false })).toEqual([]);
  });

  it('does not make a path of an address a second link', () => {
    expect(findLinks('https://host.dev/a.ts:3', context)).toHaveLength(1);
    expect(
      findLinks('see https://x.dev and src/a.ts:1', context).map((link) => link.target.kind),
    ).toEqual(['url', 'file']);
  });

  it('resolves and scopes a path as POSIX does', () => {
    expect(resolvePath('/a/b', './c/../d')).toBe('/a/b/d');
    expect(resolvePath('/a/b', '/x/y')).toBe('/x/y');
    expect(insideFolder('/a/', '/a/b')).toBe('b');
    expect(insideFolder('/a', '/ab/c')).toBeNull();
  });
});
