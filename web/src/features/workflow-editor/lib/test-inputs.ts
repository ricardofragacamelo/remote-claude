import type { WorkflowOutlineInputsItem } from '@remote-claude/contracts';

/** A value of the form of a test as the input's type reads it: a list is one item per line. */
export function inputValueOf(input: WorkflowOutlineInputsItem, text: string): unknown {
  if (input.type === 'list') {
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
  }
  if (input.type === 'number') {
    return text === '' ? undefined : Number(text);
  }
  if (input.type === 'boolean') {
    return text === 'true';
  }
  return text === '' ? undefined : text;
}

/** The text a value shows in the form: a list one item per line (a test case opened). */
export function inputTextOf(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map(String).join('\n');
  }
  return value === undefined || value === null ? '' : String(value);
}

/** The first value the form shows: the example, else the default. */
export function initialInputOf(input: WorkflowOutlineInputsItem): string {
  return input.example ?? input.defaultValue ?? '';
}

/** The inputs of [inputs] as the form's texts read them — what is left empty is left out. */
export function inputsFrom(
  inputs: readonly WorkflowOutlineInputsItem[],
  texts: Readonly<Record<string, string>>,
): Readonly<Record<string, unknown>> {
  return Object.fromEntries(
    inputs
      .map((input) => [input.name, inputValueOf(input, texts[input.name] ?? '')] as const)
      .filter(([, value]) => value !== undefined),
  );
}

/** The inputs of a test nobody filled: each from its example (plan 42, S-70 — the menu of a node). */
export function exampleInputs(
  inputs: readonly WorkflowOutlineInputsItem[],
): Readonly<Record<string, unknown>> {
  return inputsFrom(
    inputs,
    Object.fromEntries(inputs.map((input) => [input.name, initialInputOf(input)])),
  );
}
