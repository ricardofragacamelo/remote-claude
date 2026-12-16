import { indentOf, isSilent, sensitiveLines } from './sensitive';
import type { SensitiveLine } from './sensitive';

/** A step of the text, with its lines worth a look. */
export interface StepReview {
  /** `null` — the lines written outside any step. */
  readonly name: string | null;
  readonly action: string | null;
  /** What `permissions` says, when the step says it. */
  readonly permissions: string | null;
  /** How many things its `allow` list approves. */
  readonly grants: number;
  readonly lines: readonly SensitiveLine[];
}

/** One thing a session does without asking, once for the whole workflow. */
export interface Grant {
  /** The canonical kind — or `null` for a command the workflow runs by itself. */
  readonly kind: string | null;
  /** The command, or the folder. */
  readonly scope: string;
  /** How many steps say it. */
  readonly steps: number;
}

type Said = Omit<Grant, 'steps'>;

/** A limit of a run that is only there when the text writes it. */
export type UnsetLimit = 'timeout' | 'maxCostUsd';

/** What turning a version on hands out: summed up, and step by step. */
export interface ActivationReview {
  readonly grants: readonly Grant[];
  readonly steps: readonly StepReview[];
  /** The limits the text does not set: the run has none of them (plan 32, D-84). */
  readonly unlimited: readonly UnsetLimit[];
  /** The lines of an `allow` list nobody could sum up: shown as they are, never left out. */
  readonly unread: readonly SensitiveLine[];
}

interface Step {
  readonly name: string;
  readonly action: string;
  readonly from: number;
  readonly to: number;
}

/** A line that takes part in the structure of the text. */
interface Entry {
  readonly line: number;
  readonly indent: number;
  readonly content: string;
}

const VALUE = String.raw`("(?:[^"\\]|\\.)*"|'[^']*'|[^,}\s][^,}]*)`;
const FIELD = new RegExp(String.raw`\b(kind|under|command):\s*${VALUE}`, 'g');

/** A scalar as it is written, without its quotes. */
function unquoted(value: string): string {
  return value
    .trim()
    .replace(/^"(.*)"$/, '$1')
    .replace(/^'(.*)'$/, '$1');
}

/** The lines of the structure: never a comment, nor what a block of text (`prompt: |`) says. */
function entriesOf(text: string): readonly Entry[] {
  let block: number | null = null;
  return text.split('\n').flatMap((content, index) => {
    const indent = indentOf(content);
    if (isSilent(content) || (block !== null && indent > block)) {
      return [];
    }
    block = /:\s*[|>][-+\d]*\s*(#.*)?$/.test(content) ? indent : null;
    return [{ line: index + 1, indent, content }];
  });
}

/**
 * The steps of the text and the lines each one takes: a name on a line of its own, with an `action`
 * under it.
 */
function stepsOf(text: string): readonly Step[] {
  const entries = entriesOf(text);
  return entries.flatMap(({ content, indent }, index) => {
    const action = /^\s*action:\s*([\w.-]+)/.exec(content)?.[1];
    const parent = entries.slice(0, index).findLast((entry) => entry.indent < indent);
    if (action === undefined || parent === undefined) {
      return [];
    }
    const next = entries.slice(index).find((entry) => entry.indent <= parent.indent);
    return [
      {
        name: unquoted(parent.content.replace(/:\s*(#.*)?$/, '')),
        action,
        from: parent.line,
        to: (next?.line ?? Number.POSITIVE_INFINITY) - 1,
      },
    ];
  });
}

/** The innermost step a line is written in. */
function stepAt(steps: readonly Step[], line: number): Step | undefined {
  return steps.filter((step) => step.from <= line && line <= step.to).at(-1);
}

/** One item of an `allow` list, as it is written: on one line, or a field on each. */
interface Item {
  text: string;
  readonly lines: SensitiveLine[];
}

/** The items written on one line of an `allow` list — none on the line of the key alone. */
function piecesOf(line: SensitiveLine): readonly string[] {
  const content = line.text.replace(/^(-\s+)?allow:\s*/, '');
  const pieces = content.match(/\{(?:"[^"]*"|[^{}"])*\}/g) ?? [content];
  return pieces.filter((piece) => /[^\s[\]]/.test(piece));
}

/** The items of the `allow` lists among [lines], in either way of writing them. */
function itemsOf(lines: readonly SensitiveLine[]): readonly Item[] {
  const items: Item[] = [];
  for (const line of lines) {
    for (const piece of piecesOf(line)) {
      const open = /^[{-]/.test(piece) ? undefined : items.at(-1);
      if (open === undefined) {
        items.push({ text: piece, lines: [line] });
      } else {
        open.text += `, ${piece}`;
        open.lines.push(line);
      }
    }
  }
  return items;
}

/** What an item approves — `null` when it does not say both a kind and its scope. */
function grantOf(item: Item): Said | null {
  const fields = new Map(
    [...item.text.matchAll(FIELD)].map(([, field, value = '']) => [field, unquoted(value)]),
  );
  const kind = fields.get('kind');
  const scope = fields.get('under') ?? fields.get('command');
  return kind === undefined || scope === undefined ? null : { kind, scope };
}

/** The command of a line that runs one — `command: npm test`. */
function commandOf(line: SensitiveLine): string {
  return unquoted(line.text.replace(/^(-\s+)?(command|verify):\s*/, ''));
}

/** One step, with its [lines]. */
function stepReview(step: Step | undefined, lines: readonly SensitiveLine[]): StepReview {
  const autonomy = lines.find((line) => line.kind === 'autonomy')?.text ?? '';
  return {
    name: step?.name ?? null,
    action: step?.action ?? null,
    permissions: /permissions:\s*([\w-]+)/.exec(autonomy)?.[1] ?? null,
    grants: itemsOf(lines.filter((line) => line.kind === 'allow')).length,
    lines,
  };
}

/** The limits of time and cost the text leaves out of its `limits`, on one line or on many. */
function unsetLimits(text: string): readonly UnsetLimit[] {
  const entries = entriesOf(text);
  const start = entries.findIndex(({ content }) => /^limits:/.test(content));
  const end = entries.findIndex(({ indent }, index) => index > start && indent === 0);
  const limits = start === -1 ? [] : entries.slice(start, end === -1 ? undefined : end);
  const written = limits.map(({ content }) => content.replace(/\s#.*$/, '')).join('\n');
  return (['timeout', 'maxCostUsd'] as const).filter(
    (limit) => !new RegExp(String.raw`\b${limit}:\s*[^\s,}]`).test(written),
  );
}

/** Every grant of the [steps] once, with how many of them say it. */
function grantsOf(steps: readonly StepReview[]): readonly Grant[] {
  const grants = new Map<string, Grant>();
  for (const { lines } of steps) {
    const said = [
      ...lines
        .filter((line) => line.kind === 'command')
        .map((line): Said => ({ kind: null, scope: commandOf(line) })),
      ...itemsOf(lines.filter((line) => line.kind === 'allow')).flatMap(
        (item) => grantOf(item) ?? [],
      ),
    ];
    for (const [key, grant] of new Map(said.map((one) => [JSON.stringify(one), one]))) {
      grants.set(key, { ...grant, steps: (grants.get(key)?.steps ?? 0) + 1 });
    }
  }
  return [...grants.values()];
}

/**
 * What turning [text] on hands out (plan 32, S-189): every grant once, however many steps repeat it,
 * and the lines it comes from, step by step. Nothing {@link sensitiveLines} found is left out of the
 * steps, and an item that cannot be summed up is handed over as it is written.
 */
export function reviewOf(text: string): ActivationReview {
  const steps = stepsOf(text);
  const found = new Map<Step | undefined, SensitiveLine[]>();
  for (const line of sensitiveLines(text)) {
    const step = stepAt(steps, line.line);
    found.set(step, [...(found.get(step) ?? []), line]);
  }
  const reviewed = [...found].map(([step, lines]) => stepReview(step, lines));
  const items = itemsOf(
    reviewed.flatMap(({ lines }) => lines.filter((line) => line.kind === 'allow')),
  );
  return {
    grants: grantsOf(reviewed),
    steps: reviewed,
    unlimited: unsetLimits(text),
    unread: items.filter((item) => grantOf(item) === null).flatMap((item) => item.lines),
  };
}
