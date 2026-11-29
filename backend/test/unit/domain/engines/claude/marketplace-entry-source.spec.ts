import { describe, expect, it } from 'vitest';

import {
  externalUrlRefusal,
  marketplaceEntrySourceOf,
  pinOf,
  UNKNOWN_SOURCE_KIND,
} from '@domain/engines/claude';

const URL_A = 'https://example.com/owner/plugin.git';
const SHA = '0123456789abcdef0123456789abcdef01234567';
const UNKNOWN = { type: 'unsupported', kind: UNKNOWN_SOURCE_KIND };

describe('marketplaceEntrySourceOf — plan 29, B-03', () => {
  it.each(['./plugins/x', 'plugins/x'])(
    'reads the relative string %s as a marketplace folder — S-03',
    (raw) => {
      expect(marketplaceEntrySourceOf(raw)).toEqual({ type: 'marketplace', path: raw });
    },
  );

  it('reads a url entry as another repository, at its root, fixed at its sha — S-04', () => {
    expect(marketplaceEntrySourceOf({ source: 'url', url: URL_A, sha: SHA })).toEqual({
      type: 'git',
      repository: URL_A,
      path: null,
      sha: SHA,
      ref: null,
    });
  });

  it('reads a git-subdir entry with its folder and both pins — S-05', () => {
    const raw = { source: 'git-subdir', url: URL_A, path: 'plugins/ext', ref: 'main', sha: SHA };

    expect(marketplaceEntrySourceOf(raw)).toEqual({
      type: 'git',
      repository: URL_A,
      path: 'plugins/ext',
      sha: SHA,
      ref: 'main',
    });
  });

  it('reads a github entry as its https address — S-06', () => {
    expect(marketplaceEntrySourceOf({ source: 'github', repo: 'owner/name' })).toEqual({
      type: 'git',
      repository: 'https://github.com/owner/name.git',
      path: null,
      sha: null,
      ref: null,
    });
  });

  it.each(['npm', 'pip', 'command'])('names the %s kind as unsupported — S-07', (kind) => {
    expect(marketplaceEntrySourceOf({ source: kind, package: 'x' })).toEqual({
      type: 'unsupported',
      kind,
    });
  });

  it.each([
    ['an object with no source', {}],
    ['a kind that is not a word', { source: 'Not A Kind!' }],
    ['a kind that is not text', { source: 42 }],
    ['a url entry with no url', { source: 'url' }],
    ['a url entry whose url is not text', { source: 'url', url: 42 }],
    ['a url entry whose url is blank', { source: 'url', url: '   ' }],
    ['a git-subdir entry with no url', { source: 'git-subdir', path: 'x' }],
    ['a github repo with no slash', { source: 'github', repo: 'owner' }],
    ['a github repo that is not text', { source: 'github', repo: ['owner/name'] }],
    ['null', null],
    ['an array', ['url']],
    ['a number', 7],
  ])('answers unsupported, never throws, for %s — S-08', (_label, raw) => {
    expect(marketplaceEntrySourceOf(raw)).toEqual(UNKNOWN);
  });

  it('names an unknown but well-formed kind by its own word — S-08', () => {
    expect(marketplaceEntrySourceOf({ source: 'docker' })).toEqual({
      type: 'unsupported',
      kind: 'docker',
    });
  });

  it.each([
    ['39 characters', SHA.slice(1)],
    ['41 characters', `${SHA}0`],
    ['not hexadecimal', 'g'.repeat(40)],
    ['not text', 1234],
  ])('drops a sha of %s, keeping the ref — S-09', (_label, sha) => {
    const source = marketplaceEntrySourceOf({ source: 'url', url: URL_A, sha, ref: 'v1' });

    expect(source).toMatchObject({ type: 'git', sha: null, ref: 'v1' });
  });

  it('accepts a sha of exactly 40 hexadecimals, in either case — S-09', () => {
    const source = marketplaceEntrySourceOf({ source: 'url', url: URL_A, sha: SHA.toUpperCase() });

    expect(source).toMatchObject({ type: 'git', sha: SHA });
  });

  it('reads an empty path as the root of the repository — S-10', () => {
    const source = marketplaceEntrySourceOf({ source: 'git-subdir', url: URL_A, path: '' });

    expect(source).toMatchObject({ type: 'git', path: null });
  });

  it.each(['/etc', '../outside'])(
    'keeps the path %s for the listing — the install refuses it — S-10',
    (entryPath) => {
      const source = marketplaceEntrySourceOf({
        source: 'git-subdir',
        url: URL_A,
        path: entryPath,
      });

      expect(source).toMatchObject({ type: 'git', path: entryPath });
    },
  );

  it.each(['main', 'release/v1.2', 'v1.0.0'])('accepts the plain ref %s', (ref) => {
    expect(marketplaceEntrySourceOf({ source: 'url', url: URL_A, ref })).toMatchObject({
      type: 'git',
      ref,
    });
  });

  it.each(['main:evil', 'a..b', '-upload', 'with space'])(
    'refuses the whole entry for the ref %s, never falling back to HEAD',
    (ref) => {
      expect(marketplaceEntrySourceOf({ source: 'url', url: URL_A, ref })).toEqual(UNKNOWN);
    },
  );
});

describe('externalUrlRefusal — plan 29, B-05', () => {
  const HTTPS = ['https'];

  it('lets an https address through with the default list — S-25', () => {
    expect(externalUrlRefusal(URL_A, HTTPS)).toBeNull();
  });

  it.each(['file:///srv/ext', 'ssh://host/r.git', 'git://host/r.git', 'http://host/r.git'])(
    'refuses %s with the default list — S-26',
    (url) => {
      expect(externalUrlRefusal(url, HTTPS)).toBe(
        'the address uses a scheme the configuration does not allow',
      );
    },
  );

  it('lets a file address through once the list names file — S-27', () => {
    expect(externalUrlRefusal('file:///srv/ext', ['https', 'file'])).toBeNull();
  });

  it.each(['https://user:secret@host/r.git', 'https://user@host/r.git'])(
    'refuses an address carrying a credential — S-28',
    (url) => {
      expect(externalUrlRefusal(url, HTTPS)).toBe('the address carries a credential');
    },
  );

  it('refuses an address beginning with a dash before reading it as a URL — S-29', () => {
    expect(externalUrlRefusal('--upload-pack=touch /tmp/x', HTTPS)).toBe(
      'the address begins with a dash',
    );
  });

  it('refuses the ext transport — S-30', () => {
    expect(externalUrlRefusal('ext::sh -c touch% /tmp/x', HTTPS)).not.toBeNull();
  });

  it.each(['/tmp/x', '../x'])('refuses the bare local path %s — S-30', (url) => {
    expect(externalUrlRefusal(url, HTTPS)).toBe('the address is not a URL');
  });
});

describe('pinOf — plan 29, D-02', () => {
  const base = { type: 'git' as const, repository: URL_A, path: null };

  it('is the sha when the catalogue publishes one', () => {
    expect(pinOf({ ...base, sha: SHA, ref: 'main' })).toBe(SHA);
  });

  it('is the ref when there is no sha', () => {
    expect(pinOf({ ...base, sha: null, ref: 'main' })).toBe('main');
  });

  it('is null when the catalogue fixes nothing', () => {
    expect(pinOf({ ...base, sha: null, ref: null })).toBeNull();
  });
});
