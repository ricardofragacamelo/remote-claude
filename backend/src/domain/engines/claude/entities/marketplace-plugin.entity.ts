import { BLOCKED_URL_KIND, externalUrlRefusal, pinOf } from '../services/marketplace-entry-source';
import type { MarketplaceEntrySource } from '../services/marketplace-entry-source';
import type { PluginOrigin, PluginState } from './plugin.entity';

/**
 * Where an entry's plugin comes from, as the catalogue screen shows it (plan 29, B-01, B-03) — the
 * flat shape of the wire: `sourceType`, then what only some types have, `null` where a type has none.
 */
export interface MarketplaceEntryOrigin {
  readonly sourceType: 'marketplace' | 'git' | 'unsupported';
  /** The other git repository, for `git`. */
  readonly repository: string | null;
  /** The plugin's folder inside its repository; `null` for the root, and for `unsupported`. */
  readonly path: string | null;
  /** The commit the catalogue fixes a `git` entry at, else its ref, else `null` (D-02). */
  readonly pin: string | null;
  /** Why an `unsupported` entry is: the catalogue's own kind, or `blockedUrl` (B-05). */
  readonly unsupportedKind: string | null;
}

/**
 * One plugin a marketplace's own `.claude-plugin/marketplace.json` lists (plan 13, B-47).
 *
 * `supported` is `false` exactly when the origin is `unsupported` — a kind this product does not
 * install (plan 29, D-01), or another repository whose address the configuration does not allow
 * (B-05). Such an entry is still shown, with why, but can never be installed — `PLUGIN_PATH_INVALID`
 * if it is tried.
 */
export interface MarketplacePluginEntry {
  readonly name: string;
  readonly description: string | null;
  readonly supported: boolean;
  readonly origin: MarketplaceEntryOrigin;
}

/**
 * The {@link MarketplaceEntryOrigin} of a source, under the schemes the configuration allows for
 * another repository (plan 29, B-03, B-05): a `git` entry whose address is refused is shown as
 * `unsupported`, `blockedUrl` — never offered for an install that would be refused.
 */
export function entryOriginOf(
  source: MarketplaceEntrySource,
  schemes: readonly string[],
): MarketplaceEntryOrigin {
  if (source.type === 'marketplace') {
    return {
      sourceType: 'marketplace',
      repository: null,
      path: source.path,
      pin: null,
      unsupportedKind: null,
    };
  }
  if (source.type === 'unsupported') {
    return unsupportedOrigin(source.kind);
  }
  if (externalUrlRefusal(source.repository, schemes) !== null) {
    return unsupportedOrigin(BLOCKED_URL_KIND);
  }
  return {
    sourceType: 'git',
    repository: source.repository,
    path: source.path,
    pin: pinOf(source),
    unsupportedKind: null,
  };
}

function unsupportedOrigin(kind: string): MarketplaceEntryOrigin {
  return {
    sourceType: 'unsupported',
    repository: null,
    path: null,
    pin: null,
    unsupportedKind: kind,
  };
}

/** What a marketplace's own manifest declares (plan 13, B-47): its name, and the plugins it lists. */
export interface MarketplaceManifest {
  readonly name: string;
  readonly plugins: readonly MarketplacePluginEntry[];
}

/**
 * Where a plugin's state sits once a marketplace's own standing is taken into account (plan 13,
 * B-47, S-213): `marketplaceNotAllowed` overrides whatever {@link import('./plugin.entity').pluginStateOf}
 * says — a plugin whose marketplace left the allowlist file is not "current" or "changed", it is a
 * plugin nothing may compose into a new session any more, and the screen has to say so distinctly
 * from either of those two.
 *
 * A local plugin (`origin: 'local'`) is never affected: it has no marketplace to lose.
 */
export function effectivePluginState(
  plugin: { readonly origin: PluginOrigin; readonly marketplace: string | null },
  marketplaceAllowed: boolean,
  digestState: Exclude<PluginState, 'marketplaceNotAllowed'>,
): PluginState {
  if (plugin.origin === 'marketplace' && !marketplaceAllowed) {
    return 'marketplaceNotAllowed';
  }
  return digestState;
}
