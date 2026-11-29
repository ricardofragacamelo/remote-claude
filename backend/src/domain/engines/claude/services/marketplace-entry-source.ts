/**
 * Where a marketplace entry's plugin comes from, read from the `source` of its `marketplace.json`
 * (plan 29, B-03; D-01).
 *
 * - `marketplace` — a folder of the marketplace's own repository: the relative string the plan 13
 *   installed (D-68);
 * - `git` — another git repository, the plugin at its root (`url`, `github`) or in a folder of it
 *   (`git-subdir`), fixed at the commit the catalogue publishes when it publishes one;
 * - `unsupported` — anything this product does not install: a package manager (`npm`, `pip`), a
 *   command, or a shape it does not know. Named by the catalogue's own word, so the screen can say why.
 *
 * Pure and total: whatever the catalogue wrote, the answer is one of the three, never an exception —
 * a catalogue is somebody else's file.
 */
export type MarketplaceEntrySource =
  | { readonly type: 'marketplace'; readonly path: string }
  | {
      readonly type: 'git';
      readonly repository: string;
      readonly path: string | null;
      readonly sha: string | null;
      readonly ref: string | null;
    }
  | { readonly type: 'unsupported'; readonly kind: string };

/** The kind an unsupported entry is named by when the catalogue's own word is not a usable one. */
export const UNKNOWN_SOURCE_KIND = 'unknown';

/** The kind of a `git` entry whose address the configuration does not allow (B-05). */
export const BLOCKED_URL_KIND = 'blockedUrl';

const FULL_SHA = /^[0-9a-f]{40}$/;
const KIND_WORD = /^[a-z][a-z0-9-]{0,31}$/;
const GITHUB_REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
/** A branch or tag name: no leading dash (an option to `git`), no `:` (a refspec), no `..`. */
const REF_NAME = /^(?!-)(?!.*\.\.)[A-Za-z0-9._/-]{1,200}$/;

function textOf(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** The `sha` when it is a full commit — anything else is dropped, never accepted crooked (S-09). */
function shaOf(value: unknown): string | null {
  const text = textOf(value)?.toLowerCase() ?? null;
  return text !== null && FULL_SHA.test(text) ? text : null;
}

function kindOf(value: unknown): string {
  const text = textOf(value);
  return text !== null && KIND_WORD.test(text) ? text : UNKNOWN_SOURCE_KIND;
}

function gitEntry(
  repository: string | null,
  path: string | null,
  raw: Record<string, unknown>,
): MarketplaceEntrySource {
  const ref = textOf(raw['ref']);
  // A ref that is not a plain name is not dropped for `HEAD`: that would install something the
  // catalogue did not name. The entry is not installable instead.
  if (repository === null || (ref !== null && !REF_NAME.test(ref))) {
    return { type: 'unsupported', kind: UNKNOWN_SOURCE_KIND };
  }
  return { type: 'git', repository, path, sha: shaOf(raw['sha']), ref };
}

function githubRepository(value: unknown): string | null {
  const repo = textOf(value);
  return repo !== null && GITHUB_REPO.test(repo) ? `https://github.com/${repo}.git` : null;
}

/** The source of one entry — {@link MarketplaceEntrySource}. */
export function marketplaceEntrySourceOf(raw: unknown): MarketplaceEntrySource {
  if (typeof raw === 'string') {
    return { type: 'marketplace', path: raw };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { type: 'unsupported', kind: UNKNOWN_SOURCE_KIND };
  }

  const entry = raw as Record<string, unknown>;
  switch (entry['source']) {
    case 'url':
      return gitEntry(textOf(entry['url']), null, entry);
    case 'git-subdir':
      return gitEntry(textOf(entry['url']), textOf(entry['path']), entry);
    case 'github':
      return gitEntry(githubRepository(entry['repo']), null, entry);
    default:
      return { type: 'unsupported', kind: kindOf(entry['source']) };
  }
}

/**
 * Why the address of a `git` entry is refused, or `null` when it may be fetched (plan 29, B-05; D-04).
 *
 * The marketplace's own URL is the operator's, written in the allowlist file; an entry's is the
 * catalogue's — somebody else's text. So it passes only with a scheme the configuration lists, with
 * no credential in it (nothing of the catalogue's would be ours to send, nor to log), and never
 * beginning with `-`, which `git` would read as an option. A bare path, `ext::` and every scheme
 * left out of [schemes] are refused here; the `git` that fetches is held to the same list.
 *
 * @param schemes lower-case scheme names, as the configuration holds them
 */
export function externalUrlRefusal(url: string, schemes: readonly string[]): string | null {
  if (url.startsWith('-')) {
    return 'the address begins with a dash';
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'the address is not a URL';
  }

  const scheme = parsed.protocol.replace(/:$/, '').toLowerCase();
  if (!schemes.includes(scheme)) {
    return 'the address uses a scheme the configuration does not allow';
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return 'the address carries a credential';
  }
  return null;
}

/** What the catalogue fixes a `git` entry at: the commit, else the ref, else nothing (D-02). */
export function pinOf(source: Extract<MarketplaceEntrySource, { type: 'git' }>): string | null {
  return source.sha ?? source.ref;
}
