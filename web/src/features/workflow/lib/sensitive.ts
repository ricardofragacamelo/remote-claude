/** What a line of a workflow does that its reviewer should see before turning it on (S-189). */
export type SensitiveKind =
  | 'autonomy'
  | 'allow'
  | 'session'
  | 'command'
  | 'notify'
  | 'folder'
  | 'engine'
  // Plan 42, D-17: what a workflow sends outside, and when it runs by itself.
  | 'mail'
  | 'webhook'
  | 'content'
  | 'schedule';

/** One line worth a look, with what it is. */
export interface SensitiveLine {
  readonly line: number;
  readonly kind: SensitiveKind;
  readonly text: string;
}

const RULES: readonly (readonly [RegExp, SensitiveKind])[] = [
  [/\bpermissions:\s*(auto|rules-only|ask-human|rules-then-human|read-only)\b/, 'autonomy'],
  [/\{\s*kind:|^\s*-\s*kind:|\ballow:/, 'allow'],
  [/\baction:\s*session\.start\b/, 'session'],
  [/\b(command|verify):\s*\S/, 'command'],
  [/\baction:\s*notify\b/, 'notify'],
  [/\baction:\s*email\.send\b|^\s*to:\s*\S/, 'mail'],
  [/\baction:\s*webhook\.call\b|^\s*url:\s*\S/, 'webhook'],
  [/\bincludeContent:\s*true\b/, 'content'],
  [/\bon:\s*schedule\b|^\s*(cron|timezone):\s*\S/, 'schedule'],
  [/\b(workspace|folder):\s*\S/, 'folder'],
  [/\bengine:\s*\S/, 'engine'],
];

/** How far in a line starts. */
export function indentOf(content: string): number {
  return content.length - content.trimStart().length;
}

/** Whether a line says nothing: blank, or a comment. */
export function isSilent(content: string): boolean {
  return /^\s*(#|$)/.test(content);
}

/**
 * The lines of [text] that hand autonomy out — a session's permissions and every line of its `allow`
 * list, however the item is written —, the commands a step runs, what it says, and the folders and
 * the engines it reaches (S-189). Read in the text the person reviews, never in a parse of it: what
 * is highlighted is what will run.
 */
export function sensitiveLines(text: string): readonly SensitiveLine[] {
  /** How far in the `allow:` being read starts; `null` outside one. */
  let allow: number | null = null;

  return text.split('\n').flatMap((content, index) => {
    if (isSilent(content)) {
      return [];
    }
    const indent = indentOf(content);
    // YAML lets the items of a list sit at the same indentation as its key.
    if (allow !== null && indent <= allow && !(indent === allow && /^\s*-/.test(content))) {
      allow = null;
    }
    const kind =
      allow === null ? RULES.find(([pattern]) => pattern.test(content))?.[1] : ('allow' as const);
    if (/^\s*(-\s+)?allow:/.test(content)) {
      allow = indent;
    }
    return kind === undefined ? [] : [{ line: index + 1, kind, text: content.trim() }];
  });
}
