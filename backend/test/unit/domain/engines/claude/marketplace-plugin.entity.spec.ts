import { describe, expect, it } from 'vitest';

import { BLOCKED_URL_KIND, effectivePluginState, entryOriginOf } from '@domain/engines/claude';

describe('effectivePluginState — plan 13, B-47, S-213', () => {
  it('passes the digest-based state through for a local plugin, regardless of the allowlist', () => {
    const local = { origin: 'local' as const, marketplace: null };

    expect(effectivePluginState(local, false, 'current')).toBe('current');
    expect(effectivePluginState(local, true, 'changed')).toBe('changed');
  });

  it('passes the digest-based state through for a marketplace plugin whose marketplace is still allowed', () => {
    const plugin = { origin: 'marketplace' as const, marketplace: 'acme' };

    expect(effectivePluginState(plugin, true, 'current')).toBe('current');
    expect(effectivePluginState(plugin, true, 'unreadable')).toBe('unreadable');
  });

  it('overrides to marketplaceNotAllowed when a marketplace plugin’s marketplace is no longer allowed', () => {
    const plugin = { origin: 'marketplace' as const, marketplace: 'acme' };

    expect(effectivePluginState(plugin, false, 'current')).toBe('marketplaceNotAllowed');
    expect(effectivePluginState(plugin, false, 'changed')).toBe('marketplaceNotAllowed');
    expect(effectivePluginState(plugin, false, 'unreadable')).toBe('marketplaceNotAllowed');
  });
});

describe('entryOriginOf — plan 29, B-03, B-05', () => {
  const HTTPS = ['https'];
  const SHA = 'c'.repeat(40);

  it('says a folder of the marketplace, with its path and nothing else', () => {
    expect(entryOriginOf({ type: 'marketplace', path: './plugins/x' }, HTTPS)).toEqual({
      sourceType: 'marketplace',
      repository: null,
      path: './plugins/x',
      pin: null,
      unsupportedKind: null,
    });
  });

  it('says another repository, with its folder and the commit it is fixed at', () => {
    const source = {
      type: 'git' as const,
      repository: 'https://example.com/ext.git',
      path: 'plugins/ext',
      sha: SHA,
      ref: 'main',
    };

    expect(entryOriginOf(source, HTTPS)).toEqual({
      sourceType: 'git',
      repository: 'https://example.com/ext.git',
      path: 'plugins/ext',
      pin: SHA,
      unsupportedKind: null,
    });
  });

  it('says an unsupported kind by the catalogue’s own word', () => {
    expect(entryOriginOf({ type: 'unsupported', kind: 'npm' }, HTTPS)).toEqual({
      sourceType: 'unsupported',
      repository: null,
      path: null,
      pin: null,
      unsupportedKind: 'npm',
    });
  });

  it('shows a repository whose address the configuration refuses as blockedUrl — S-26', () => {
    const source = {
      type: 'git' as const,
      repository: 'file:///srv/ext',
      path: null,
      sha: null,
      ref: null,
    };

    expect(entryOriginOf(source, HTTPS)).toEqual({
      sourceType: 'unsupported',
      repository: null,
      path: null,
      pin: null,
      unsupportedKind: BLOCKED_URL_KIND,
    });
    expect(entryOriginOf(source, ['https', 'file']).sourceType).toBe('git');
  });
});
