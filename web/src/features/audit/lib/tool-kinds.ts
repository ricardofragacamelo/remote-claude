import {
  Bot,
  CircleHelp,
  FilePen,
  FilePlus,
  FileText,
  FileX,
  FolderInput,
  Globe,
  ListTodo,
  MessageSquareText,
  MessageCircleQuestion,
  Plug,
  ScrollText,
  Search,
  SquareTerminal,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { TFunction } from 'i18next';

import type { ToolSubject } from '@remote-claude/contracts';

/**
 * The tool of an invocation, drawn by its `kind` (plan 14, B-16, D-09): an icon and the subject at a
 * glance — never a table of an engine's tool names. The name of the line is the label the backend
 * built, translated; an unknown kind falls to the generic line, its engine's name shown as text only.
 */
const ICONS: ReadonlyMap<string, LucideIcon> = new Map([
  ['file.read', FileText],
  ['file.edit', FilePen],
  ['file.write', FilePlus],
  ['file.delete', FileX],
  ['file.move', FolderInput],
  ['search', Search],
  ['shell', SquareTerminal],
  ['shell.output', ScrollText],
  ['web.fetch', Globe],
  ['web.search', Globe],
  ['mcp', Plug],
  ['agent', Bot],
  ['question', MessageCircleQuestion],
  ['plan', ListTodo],
  ['tasks', ListTodo],
  ['answer', MessageSquareText],
  ['other', Wrench],
]);

/** The icon of a kind — the generic one for a kind this build does not know (S-74). */
export function kindIcon(kind: string | null): LucideIcon {
  return (kind === null ? undefined : ICONS.get(kind)) ?? CircleHelp;
}

/** The first path of a call, and how many more there are. */
function pathsAtAGlance(paths: readonly string[] | undefined, t: TFunction): string | null {
  const [first, ...rest] = paths ?? [];
  if (first === undefined) {
    return null;
  }
  return rest.length === 0 ? first : t('audit.tool.morePaths', { path: first, count: rest.length });
}

/** What each kind shows at a glance, from its subject. */
const AT_A_GLANCE: Readonly<Record<string, (subject: ToolSubject, t: TFunction) => string | null>> =
  {
    shell: (subject) => subject.command ?? null,
    'shell.output': (subject) => subject.command ?? null,
    search: (subject) => subject.pattern ?? null,
    'web.fetch': (subject) => subject.url ?? null,
    'web.search': (subject) => subject.query ?? null,
    agent: (subject) => subject.description ?? null,
    mcp: (subject, t) =>
      subject.server === undefined || subject.tool === undefined
        ? null
        : t('audit.tool.mcp', { tool: subject.tool, server: subject.server }),
  };

/**
 * What the row shows at a glance — the command, the path, the pattern, the address — or, when the
 * subject says nothing a kind shows (a partial `mcp`, an empty subject), the input summarised as
 * JSON, never read field by field (S-75).
 */
export function subjectAtAGlance(
  kind: string,
  subject: ToolSubject,
  input: Readonly<Record<string, unknown>>,
  t: TFunction,
): string {
  const glance = kind.startsWith('file.')
    ? pathsAtAGlance(subject.paths, t)
    : (AT_A_GLANCE[kind]?.(subject, t) ?? null);

  return glance ?? summarised(input);
}

/** How much of an input the row shows when it has to show the input itself. */
const SUMMARY_LIMIT = 160;

function summarised(input: Readonly<Record<string, unknown>>): string {
  const text = JSON.stringify(input);
  return text.length > SUMMARY_LIMIT ? `${text.slice(0, SUMMARY_LIMIT - 1)}…` : text;
}
