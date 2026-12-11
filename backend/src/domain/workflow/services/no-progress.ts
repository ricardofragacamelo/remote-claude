/**
 * Whether a batch is getting anywhere (plan 34, B-14, D-15): two failures in a row that say the same,
 * once what changes on every run is taken out — durations, instants, temporary paths, ids —, or a
 * `remaining` that does not shrink across two iterations of a `repeat`. Either escalates before the
 * next attempt: a third try at the same failure costs a session and learns nothing.
 */

/** What changes from one run of the same failure to the next, and is not the failure. */
const NOISE: readonly [RegExp, string][] = [
  [/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?/g, '<instant>'],
  [/\b\d{1,2}:\d{2}:\d{2}(\.\d+)?\b/g, '<time>'],
  [/\/(tmp|var\/folders)\/[^\s'":]+/g, '<tmp>'],
  [/\b[0-9a-f]{12,}\b/gi, '<id>'],
  [/\b\d+(\.\d+)?\s?(ms|s|sec|m|min)\b/gi, '<duration>'],
  [/\(\d+(\.\d+)?\s?(ms|s)\)/g, '(<duration>)'],
];

/** A failure as two runs of it compare: the summary without what always changes. */
export function failureSignature(summary: string): string {
  return NOISE.reduce((text, [pattern, mark]) => text.replace(pattern, mark), summary)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join('\n');
}

/** Whether two failures in a row are the same one (S-70). An empty summary says nothing to compare. */
export function sameFailure(previous: string, current: string): boolean {
  const before = failureSignature(previous);
  return before !== '' && before === failureSignature(current);
}

/** Whether a `repeat` went nowhere: what is left did not shrink from one iteration to the next (S-71). */
export function remainingStuck(previous: readonly string[], current: readonly string[]): boolean {
  return previous.length > 0 && current.length >= previous.length;
}
