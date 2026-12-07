/** What a line of a workflow does that its reviewer should see before turning it on (S-189). */
export type SensitiveKind = 'autonomy' | 'allow' | 'session' | 'notify' | 'folder' | 'engine';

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
  [/\baction:\s*notify\b/, 'notify'],
  [/\b(workspace|folder):\s*\S/, 'folder'],
  [/\bengine:\s*\S/, 'engine'],
];

/**
 * The lines of [text] that hand autonomy out — a session's permissions and every item of its `allow`
 * list first —, what a step says, and the folders and the engines it reaches (S-189). Read in the
 * text the person reviews, never in a parse of it: what is highlighted is what will run.
 */
export function sensitiveLines(text: string): readonly SensitiveLine[] {
  return text.split('\n').flatMap((content, index) => {
    const rule = RULES.find(([pattern]) => pattern.test(content));
    return rule === undefined ? [] : [{ line: index + 1, kind: rule[1], text: content.trim() }];
  });
}
