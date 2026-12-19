import { isMap, isScalar, parseDocument, stringify } from 'yaml';

import type {
  DryRunChoice,
  TakenTestCases,
  TestCaseBlock,
  TestCaseFields,
} from '@application/workflow';
import { isRecord } from '@domain/shared';

/** The key of the block. */
const KEY = 'testCases';

/** The most cases one file brings — the ceiling of a workflow (D-04). */
const MOST = 50;

const NAME_MAX = 80;

function strings(value: unknown, most: number): string[] | null {
  return Array.isArray(value) &&
    value.length <= most &&
    value.every((each) => typeof each === 'string')
    ? (value as string[])
    : null;
}

function choiceOf(value: unknown): DryRunChoice | null {
  if (!isRecord(value) || typeof value['key'] !== 'string') {
    return null;
  }
  const branch = value['branch'];
  const given = value['value'];
  if (typeof branch === 'number' && Number.isInteger(branch) && given === undefined) {
    return { key: value['key'], branch };
  }
  return typeof given === 'string' && branch === undefined
    ? { key: value['key'], value: given }
    : null;
}

/** The name of a case, trimmed — `undefined` when it is none, or past 80 characters. */
function nameOf(value: unknown): string | undefined {
  const name = typeof value === 'string' ? value.trim() : '';
  return name.length > 0 && name.length <= NAME_MAX ? name : undefined;
}

/** The inputs of a case — none when absent, `undefined` when they are no map. */
function inputsOf(value: unknown): Readonly<Record<string, unknown>> | undefined {
  const inputs = value ?? {};
  return isRecord(inputs) ? inputs : undefined;
}

/** The answers of a case — `undefined` when one of them is no answer. */
function choicesOf(value: unknown): DryRunChoice[] | undefined {
  const choices = Array.isArray(value) ? value.map(choiceOf) : [];
  return choices.every((choice) => choice !== null) ? (choices as DryRunChoice[]) : undefined;
}

/** The step a case begins at — `null` for the entry, `undefined` when it is no name. */
function fromOf(value: unknown): string | null | undefined {
  const from = value ?? null;
  return from === null || typeof from === 'string' ? from : undefined;
}

/** The way a case expects — `null` for none, `undefined` when it is no way at all. */
function expectedOf(value: unknown): string[] | null | undefined {
  const expected = value ?? null;
  return expected === null ? null : (strings(expected, 2_000) ?? undefined);
}

/** One case of the block as a person wrote it — or `null`, a case the block cannot carry. */
function caseOf(value: unknown): TestCaseFields | null {
  if (!isRecord(value)) {
    return null;
  }
  const fields = {
    name: nameOf(value['name']),
    inputs: inputsOf(value['inputs']),
    choices: choicesOf(value['choices']),
    failures: strings(value['failures'] ?? [], 20) ?? undefined,
    from: fromOf(value['from']),
    expectedPath: expectedOf(value['expectedPath']),
  };
  return Object.values(fields).some((part) => part === undefined)
    ? null
    : (fields as TestCaseFields);
}

/** A case as the block writes it: only the fields that say something. */
function written(testCase: TestCaseFields): Record<string, unknown> {
  return {
    name: testCase.name,
    ...(Object.keys(testCase.inputs).length === 0 ? {} : { inputs: testCase.inputs }),
    ...(testCase.choices.length === 0 ? {} : { choices: testCase.choices }),
    ...(testCase.failures.length === 0 ? {} : { failures: testCase.failures }),
    ...(testCase.from === null ? {} : { from: testCase.from }),
    ...(testCase.expectedPath === null ? {} : { expectedPath: testCase.expectedPath }),
  };
}

type Ranged = { readonly range?: readonly [number, number, number] } | null | undefined;

/** Where a node of the text ends — [fallback] for one with no place. */
function endOf(node: Ranged, fallback: number): number {
  return node?.range?.[2] ?? fallback;
}

/** Where the block is in [text], and what it says — `null` when the text has none. */
function blockOf(
  text: string,
): { readonly start: number; readonly end: number; readonly raw: unknown } | null {
  const document = parseDocument(text);
  const contents = document.contents;
  if (document.errors.length > 0 || !isMap(contents)) {
    return null;
  }
  const pair = contents.items.find((item) => isScalar(item.key) && item.key.value === KEY);
  if (pair === undefined) {
    return null;
  }
  return {
    start: (pair.key as Ranged)?.range?.[0] ?? 0,
    end: endOf(pair.value as Ranged, text.length),
    raw: (document.toJS() as Record<string, unknown>)[KEY],
  };
}

/**
 * The `testCases:` block with the `yaml` library (plan 42, D-18): written as YAML after the text,
 * taken out by the offsets the parser gives the pair — nothing else of the text is touched.
 */
export class YamlTestCaseBlock implements TestCaseBlock {
  append(text: string, cases: readonly TestCaseFields[]): string {
    if (cases.length === 0) {
      return text;
    }
    const ended = text.endsWith('\n') ? text : `${text}\n`;
    return `${ended}${stringify({ [KEY]: cases.map(written) })}`;
  }

  take(text: string): TakenTestCases {
    const found = blockOf(text);
    if (found === null) {
      return { text, cases: [] };
    }
    const cases = (Array.isArray(found.raw) ? found.raw : [])
      .map(caseOf)
      .filter((testCase): testCase is TestCaseFields => testCase !== null)
      .slice(0, MOST);
    const before = text.slice(0, found.start);
    const after = text.slice(found.end);
    // An empty block ends where its key does: the line it leaves goes with it.
    const rest = before.endsWith('\n') && after.startsWith('\n') ? after.slice(1) : after;
    return { text: before + rest, cases };
  }
}
