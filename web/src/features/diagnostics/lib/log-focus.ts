/** The attribute every line of the list carries, with its index in the whole list. */
const ROW_ATTRIBUTE = 'data-log-row';

/**
 * The index of the line the focus is on — what the arrows move from and `Enter` opens (plan 18,
 * B-23, S-82) — or `null` when the focus is on no line. Read from the page at the moment of the key,
 * never kept: a focus remembered in state would outlive the row it was in.
 */
export function lineInFocus(): number | null {
  const row = document.activeElement?.closest(`[${ROW_ATTRIBUTE}]`);
  const index =
    row === null || row === undefined ? Number.NaN : Number(row.getAttribute(ROW_ATTRIBUTE));

  return Number.isInteger(index) ? index : null;
}
