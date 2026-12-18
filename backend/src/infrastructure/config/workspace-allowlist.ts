import { dirname, isAbsolute, resolve } from 'node:path';

import { ConfigurationError, workspaceAllowlistSchema } from '@remote-claude/config';
import type {
  RawWorkspaceMarketplace,
  RawWorkspaceRoot,
  RawWorkspaceWebhook,
} from '@remote-claude/config';
import type { WebhookEntry, WebhookHeaderValue } from '@application/workflow';
import { Workspace, WorkspacePath } from '@domain/workspace';

/*
 * The schema of the file lives in `@remote-claude/config`, where `pnpm allowlist` reads it too: one
 * schema for the boot and for the script that writes the local copy (plan 06, D-09, S-58).
 *
 * YAML rather than JSON for exactly one reason: a security boundary that cannot carry a comment
 * saying *why* a root is on it stops being reviewable the week it has six entries.
 */

/** The two questions the loader asks of the world, so a unit test can answer them itself. */
export interface AllowlistFileSystem {
  /** The file's text. Throws when it is missing or unreadable. */
  read(file: string): string;

  /**
   * The real path of the directory at `path` — every symlink resolved — or `null` when there is
   * nothing there or what is there is not a directory.
   *
   * The resolution happens here, at boot, and the **resolved** path is what the allowlist holds.
   * Otherwise a root that is itself a symlink would never contain anything: the candidate paths
   * resolve and the root does not, and every comparison fails. Resolving later instead, per
   * request, would make the security boundary depend on what the filesystem looked like at that
   * instant — the reload is explicit on purpose (D-02).
   */
  realDirectory(path: string): string | null;
}

/** Parses the YAML document, or reports that it is not a document. */
export type AllowlistParser = (text: string) => unknown;

/** A plugin marketplace the file declares (plan 13, B-47) — the schema's own shape, unchanged. */
export type DeclaredMarketplace = RawWorkspaceMarketplace;

/** What a parse of the file produces: the roots, the marketplaces, and who may open a terminal. */
export interface LoadedAllowlist {
  readonly workspaces: readonly Workspace[];
  readonly marketplaces: readonly DeclaredMarketplace[];
  /** OIDC subjects the terminal is open to (plan 12, D-08). Empty is "nobody". */
  readonly terminalUsers: ReadonlySet<string>;
  /** The destinations of `webhook.call` (plan 37, B-08). Absent in the file is none. */
  readonly webhooks: readonly WebhookEntry[];
}

/**
 * Reads the allowlist, or refuses to produce one.
 *
 * Every failure is fatal and every failure is reported at once: an operator who learns about one
 * bad root per restart is an operator who eventually stops reading the message. A backend running
 * with an allowlist it could not fully validate is worse than a backend that is down — down is
 * visible, and a root that silently vanished is not. The same discipline covers `marketplaces`: an
 * absent section is the feature switched off, never an error; a present, malformed one fails the
 * boot exactly like a malformed root — collected into the same list of problems, reported once. The
 * `terminal` section follows the same rule, with one difference: `users: []` is a **valid**, fully
 * disabled state, not the empty-is-off shorthand `marketplaces` uses — a root's `users` may never be
 * empty, but the terminal's default, for every installation that never edits this section, is
 * exactly that (plan 12, D-08).
 *
 * @param file absolute path of the allowlist file
 * @param fs how the file and the roots are read
 * @param parse how the text becomes data
 * @throws {ConfigurationError} listing every problem, each naming the value and what was expected
 */
export function loadWorkspaceAllowlist(
  file: string,
  fs: AllowlistFileSystem,
  parse: AllowlistParser,
): LoadedAllowlist {
  const document = readDocument(file, fs, parse);
  const parsed = workspaceAllowlistSchema.safeParse(document);

  if (!parsed.success) {
    throw new ConfigurationError(
      parsed.error.issues.map((issue) => `${file}: ${pathOf(issue.path)}: ${issue.message}`),
    );
  }

  const roots = resolveRoots(file, fs, parsed.data.roots);
  const marketplaceProblems = duplicateMarketplaceProblems(file, parsed.data.marketplaces ?? []);
  const problems = [...roots.problems, ...marketplaceProblems];

  if (problems.length > 0) {
    throw new ConfigurationError(problems);
  }

  return {
    workspaces: roots.workspaces,
    marketplaces: parsed.data.marketplaces ?? [],
    terminalUsers: new Set(parsed.data.terminal?.users ?? []),
    webhooks: (parsed.data.webhooks ?? []).map((entry) => webhookOf(file, entry)),
  };
}

/**
 * An entry of `webhooks:` as the backend holds it (plan 37, B-08): the users as a set, each header
 * literal or a file — a relative file resolved against the folder of the allowlist, never against
 * wherever the backend was started (D-41). The file is read when a call goes out, not here.
 */
function webhookOf(file: string, entry: RawWorkspaceWebhook): WebhookEntry {
  const headers = new Map<string, WebhookHeaderValue>();
  for (const [name, value] of Object.entries(entry.headers ?? {})) {
    headers.set(
      name,
      typeof value === 'string'
        ? { kind: 'literal', value }
        : { kind: 'file', file: resolve(dirname(file), value.file) },
    );
  }
  return {
    label: entry.label,
    origin: entry.origin,
    pathPrefix: entry.pathPrefix,
    users: new Set(entry.users),
    headers,
  };
}

/** What resolving every declared root produced: the usable ones, and every problem found. */
interface ResolvedRoots {
  readonly workspaces: Workspace[];
  readonly problems: string[];
}

/**
 * Resolves every declared root against the filesystem — absolute, existing, and turned into the
 * **resolved** path a symlinked root would otherwise never contain anything under.
 */
function resolveRoots(
  file: string,
  fs: AllowlistFileSystem,
  roots: readonly RawWorkspaceRoot[],
): ResolvedRoots {
  const problems: string[] = [];
  const workspaces: Workspace[] = [];

  for (const [index, root] of roots.entries()) {
    const where = `${file}: roots[${String(index)}]`;

    // Checked on the raw value: `WorkspacePath.create` would refuse it too, but here the message
    // can name the entry of the file rather than a path the operator never typed.
    if (!isAbsolute(root.path)) {
      problems.push(`${where}.path: "${root.path}" must be absolute`);
      continue;
    }

    // A root that does not exist is almost always a typo, and a typo in this file either locks
    // someone out or — with one character different — opens something nobody meant to open.
    const real = fs.realDirectory(WorkspacePath.create(root.path).value);

    if (real === null) {
      problems.push(`${where}.path: "${root.path}" is not an existing directory`);
      continue;
    }

    workspaces.push(
      Workspace.declare({
        root: WorkspacePath.create(real),
        label: root.label,
        authorisedUsers: root.users,
      }),
    );
  }

  return { workspaces, problems };
}

/** Every marketplace name declared more than once, each as one problem naming its entry. */
function duplicateMarketplaceProblems(
  file: string,
  marketplaces: readonly RawWorkspaceMarketplace[],
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();

  for (const [index, marketplace] of marketplaces.entries()) {
    if (seen.has(marketplace.name)) {
      problems.push(
        `${file}: marketplaces[${String(index)}].name: "${marketplace.name}" is declared more than once`,
      );
      continue;
    }
    seen.add(marketplace.name);
  }

  return problems;
}

/** The parsed file, or a `ConfigurationError` saying which of the two steps failed. */
function readDocument(file: string, fs: AllowlistFileSystem, parse: AllowlistParser): unknown {
  let text: string;

  try {
    text = fs.read(file);
  } catch {
    // Never the underlying message: it carries the absolute path of the server and, on some
    // systems, the surrounding directory listing.
    throw new ConfigurationError([`${file}: the workspace allowlist cannot be read`]);
  }

  try {
    return parse(text);
  } catch {
    throw new ConfigurationError([`${file}: the workspace allowlist is not a valid YAML document`]);
  }
}

/** `["roots", 0, "path"]` → `roots[0].path`; `["marketplaces", 0, "name"]` → `marketplaces[0].name`. */
function pathOf(segments: readonly PropertyKey[]): string {
  return segments
    .map((segment, index) => {
      if (typeof segment === 'number') {
        return `[${String(segment)}]`;
      }
      return index === 0 ? String(segment) : `.${String(segment)}`;
    })
    .join('');
}
