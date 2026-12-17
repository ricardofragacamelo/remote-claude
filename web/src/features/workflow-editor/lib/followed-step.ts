/** What became of a step the person pointed at: still there, with another name, or gone. */
export type FollowedStep =
  | { readonly kind: 'same' }
  | { readonly kind: 'renamed'; readonly name: string }
  | { readonly kind: 'gone' };

/**
 * Follows a step from a drawing to the next (plan 41, B-10): its name is there; or only one name
 * changed, at its place — it was renamed; else it is gone.
 *
 * @param before the names of the steps when it was pointed at, in the order of the drawing
 * @param after the names now
 */
export function followStep(
  name: string,
  before: readonly string[],
  after: readonly string[],
): FollowedStep {
  if (after.includes(name)) {
    return { kind: 'same' };
  }
  const gone = before.filter((each) => !after.includes(each));
  const fresh = after.filter((each) => !before.includes(each));
  const [renamed] = fresh;
  return gone.length === 1 && fresh.length === 1 && renamed !== undefined
    ? { kind: 'renamed', name: renamed }
    : { kind: 'gone' };
}
