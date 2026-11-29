import type { MarketplaceCatalogEntry } from '../types/plugin';

/** A text of the screen: its key, and what fills it. */
export interface OriginText {
  readonly key: string;
  readonly params: Readonly<Record<string, string>>;
}

const FULL_COMMIT = /^[0-9a-f]{40}$/;

/** Why an entry cannot be installed, by the catalogue's own word (plan 29, B-08). */
const UNSUPPORTED_KEYS: Readonly<Record<string, string>> = {
  npm: 'engines.claude.marketplace.unsupportedNpm',
  pip: 'engines.claude.marketplace.unsupportedPip',
  command: 'engines.claude.marketplace.unsupportedCommand',
  blockedUrl: 'engines.claude.marketplace.unsupportedBlockedUrl',
};

/**
 * A repository as a person reads it: host and path, without the scheme, a credential or `.git` —
 * `https://github.com/adobe/skills.git` is `github.com/adobe/skills`. What does not parse as a URL
 * is shown as written.
 */
export function repositoryLabel(repository: string): string {
  try {
    const url = new URL(repository);
    const label = `${url.host}${url.pathname}`.replace(/\/$/, '').replace(/\.git$/, '');
    return label === '' ? repository : label;
  } catch {
    return repository;
  }
}

/** A pin as the screen shows it: a commit cut to 12 characters, a ref as it is, none as `null`. */
export function pinLabel(pin: string | null): string | null {
  if (pin === null) {
    return null;
  }
  return FULL_COMMIT.test(pin) ? pin.slice(0, 12) : pin;
}

/**
 * The one line under an entry of the catalogue that says where it comes from — or, for one that
 * cannot be installed, why not (plan 29, B-08).
 */
export function originLine(entry: MarketplaceCatalogEntry): OriginText {
  switch (entry.sourceType) {
    case 'marketplace':
      return { key: 'engines.claude.marketplace.originMarketplace', params: {} };
    case 'git':
      return {
        key: 'engines.claude.marketplace.originGit',
        params: { repository: repositoryLabel(entry.repository ?? '') },
      };
    default:
      return {
        key:
          UNSUPPORTED_KEYS[entry.unsupportedKind ?? ''] ?? 'engines.claude.marketplace.unsupported',
        params: {},
      };
  }
}
