import { describe, expect, it } from 'vitest';

import {
  originLine,
  pinLabel,
  repositoryLabel,
} from '@/engines/claude/settings/lib/marketplace-origin';
import type { MarketplaceCatalogEntry } from '@/engines/claude/settings/types/plugin';

function entryOf(overrides: Partial<MarketplaceCatalogEntry>): MarketplaceCatalogEntry {
  return {
    name: 'a-plugin',
    description: null,
    supported: true,
    sourceType: 'marketplace',
    repository: null,
    path: null,
    pin: null,
    unsupportedKind: null,
    ...overrides,
  };
}

describe('repositoryLabel — plan 29, B-08, S-40', () => {
  it.each([
    ['https://github.com/adobe/skills.git', 'github.com/adobe/skills'],
    ['https://github.com/adobe/skills', 'github.com/adobe/skills'],
    ['https://gitlab.example.com:8443/team/repo.git/', 'gitlab.example.com:8443/team/repo'],
    ['ssh://git@host/team/repo.git', 'host/team/repo'],
  ])('reads %s as %s — no scheme, no credential, no .git', (repository, label) => {
    expect(repositoryLabel(repository)).toBe(label);
  });

  it('shows what does not parse as a URL as written', () => {
    expect(repositoryLabel('not a url')).toBe('not a url');
  });

  it('shows the whole address when the URL has neither host nor path', () => {
    expect(repositoryLabel('file:///')).toBe('file:///');
  });
});

describe('pinLabel — plan 29, B-09, S-42, S-43', () => {
  it('cuts a full commit to 12 characters', () => {
    expect(pinLabel('0f487c9b1b98d8e62dfc80ee4d28b29f5471261f')).toBe('0f487c9b1b98');
  });

  it('keeps a ref as it is, and says nothing without a pin', () => {
    expect(pinLabel('v1.5.5')).toBe('v1.5.5');
    expect(pinLabel(null)).toBeNull();
  });
});

describe('originLine — plan 29, B-08, S-39…S-41', () => {
  it('says an entry of the marketplace is in it', () => {
    expect(originLine(entryOf({}))).toEqual({
      key: 'engines.claude.marketplace.originMarketplace',
      params: {},
    });
  });

  it('says where an entry of another repository comes from', () => {
    expect(
      originLine(entryOf({ sourceType: 'git', repository: 'https://github.com/adobe/skills.git' })),
    ).toEqual({
      key: 'engines.claude.marketplace.originGit',
      params: { repository: 'github.com/adobe/skills' },
    });
  });

  it('says nothing more than an empty repository when the wire carries none', () => {
    expect(originLine(entryOf({ sourceType: 'git', repository: null })).params).toEqual({
      repository: '',
    });
  });

  it.each([
    ['npm', 'engines.claude.marketplace.unsupportedNpm'],
    ['pip', 'engines.claude.marketplace.unsupportedPip'],
    ['command', 'engines.claude.marketplace.unsupportedCommand'],
    ['blockedUrl', 'engines.claude.marketplace.unsupportedBlockedUrl'],
    ['unknown', 'engines.claude.marketplace.unsupported'],
    [null, 'engines.claude.marketplace.unsupported'],
  ])('names the reason of an unsupported %s entry', (kind, key) => {
    const entry = entryOf({ sourceType: 'unsupported', supported: false, unsupportedKind: kind });

    expect(originLine(entry)).toEqual({ key, params: {} });
  });
});
