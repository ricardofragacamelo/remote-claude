/** A link found in a line of the terminal — its columns from 1, inclusive at both ends. */
export interface FoundLink {
  readonly start: number;
  readonly end: number;
  readonly target:
    | { readonly kind: 'url'; readonly url: string }
    | {
        readonly kind: 'file';
        readonly path: string;
        readonly line: number;
        readonly column: number;
      };
}

/** Only these become a link: never `javascript:`, `data:` nor `file:` (plan 12, S-145). */
const URL_PATTERN = /\bhttps?:\/\/[^\s<>"'`]+/g;

/** `path:line` or `path:line:column`, the way a compiler and a test runner print them. */
const FILE_PATTERN =
  /(?:^|(?<=[\s('"`]))((?:\.{0,2}\/)?[\w@.+-]+(?:\/[\w@.+-]+)*\.\w+):(\d+)(?::(\d+))?/g;

/** What closes a sentence or a bracket, never the end of an address. */
const TRAILING = /[.,;:!?)\]}]+$/;

/** A path as POSIX resolves it: `.` and `..` folded, from an absolute base. */
export function resolvePath(base: string, path: string): string {
  const parts = path.startsWith('/') ? [] : base.split('/').filter(Boolean);

  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }

  return `/${parts.join('/')}`;
}

/** The path relative to the folder, or `null` when it is not inside it. */
export function insideFolder(folder: string, absolute: string): string | null {
  const root = folder.endsWith('/') ? folder.slice(0, -1) : folder;

  return absolute.startsWith(`${root}/`) ? absolute.slice(root.length + 1) : null;
}

/** Where a link is looked for: the folder of the tab, and the shell's directory now. */
export interface LinkContext {
  readonly folder: string;

  /** The directory the shell integration last reported — the folder without it. */
  readonly cwd: string;

  /** Whether a file can be opened in the editor at all (plan 07). */
  readonly editor: boolean;
}

/**
 * The links of a line (plan 12, B-19): an `http`/`https` address, and a `path:line:column`
 * relative to the shell's directory **inside the open folder** — a path outside it is text (S-146).
 */
export function findLinks(line: string, context: LinkContext): readonly FoundLink[] {
  const links: FoundLink[] = [];

  for (const match of line.matchAll(URL_PATTERN)) {
    const url = match[0].replace(TRAILING, '');
    links.push({
      start: match.index + 1,
      end: match.index + url.length,
      target: { kind: 'url', url },
    });
  }

  if (!context.editor) {
    return links;
  }

  for (const match of line.matchAll(FILE_PATTERN)) {
    const [whole, path = '', lineText = '1', columnText] = match;
    const start = match.index + whole.indexOf(path);
    const covered = links.some((link) => start + 1 >= link.start && start + 1 <= link.end);
    const relative = insideFolder(context.folder, resolvePath(context.cwd, path));

    if (!covered && relative !== null) {
      links.push({
        start: start + 1,
        end: match.index + whole.length,
        target: {
          kind: 'file',
          path: relative,
          line: Number(lineText),
          column: columnText === undefined ? 1 : Number(columnText),
        },
      });
    }
  }

  return links;
}

/** Whether an address is one a link may open — checked again at the click, not only at the match. */
export function isSafeUrl(url: string): boolean {
  try {
    const protocol = new URL(url).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}
