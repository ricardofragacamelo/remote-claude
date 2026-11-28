import type { AppError } from '@/shared/api/errors';

/** The longest label an owner may give a device, after trimming — the server's own ceiling (plan 17, D-03). */
export const DEVICE_LABEL_MAX_LENGTH = 60;

/** Any character of the Unicode "control" category — a newline in a name makes one row read as two. */
const CONTROL_CHARACTER = /\p{Cc}/u;

/** The rule a draft label broke — the same three the server names in `details[].rule`. */
export type LabelProblem = 'empty' | 'tooLong' | 'controlCharacter';

/** A draft label, read: the label to send, or the one rule it breaks. */
export type LabelCheck =
  | { readonly ok: true; readonly label: string }
  | { readonly ok: false; readonly problem: LabelProblem };

/**
 * A draft label checked before it is sent (plan 17, B-21, S-101): trimmed, 1 to
 * {@link DEVICE_LABEL_MAX_LENGTH} characters counted in code points — as the server counts them —,
 * no control character. The server checks again; this only spares a request it would refuse.
 */
export function checkLabel(draft: string): LabelCheck {
  const label = draft.trim();

  if (label.length === 0) {
    return { ok: false, problem: 'empty' };
  }

  if ([...label].length > DEVICE_LABEL_MAX_LENGTH) {
    return { ok: false, problem: 'tooLong' };
  }

  if (CONTROL_CHARACTER.test(label)) {
    return { ok: false, problem: 'controlCharacter' };
  }

  return { ok: true, label };
}

/** What each problem says, as literals — so the orphan check can see each key in use. */
export const LABEL_PROBLEM_KEYS: Readonly<Record<LabelProblem, string>> = {
  empty: 'devices.rename.empty',
  tooLong: 'devices.rename.tooLong',
  controlCharacter: 'devices.rename.controlCharacter',
};

/** What to say under the name field, as a key and its parameters. */
export interface LabelMessage {
  readonly key: string;
  readonly params?: Readonly<Record<string, unknown>>;
}

/**
 * What to say under the field (S-101): the rule the draft broke, checked here — else the server's
 * refusal, by the rule it named when it is one of the three, by its own message otherwise — else
 * nothing.
 */
export function labelMessageOf(
  problem: LabelProblem | null,
  error: AppError | null,
): LabelMessage | null {
  if (problem !== null) {
    return { key: LABEL_PROBLEM_KEYS[problem] };
  }

  if (error === null) {
    return null;
  }

  const rule = error.details.find((detail) => detail.field === 'label')?.rule;
  const known = Object.entries(LABEL_PROBLEM_KEYS).find(([each]) => each === rule)?.[1];

  return known === undefined ? { key: error.messageKey, params: error.params } : { key: known };
}
