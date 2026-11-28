/** What the DOM id of a row of the list — a table row or a card — starts with, its device's id after it. */
const ROW_PREFIX = 'device-row-';

/** The DOM id of a device's row — what a keyboard shortcut reads the row in focus by. */
export function deviceRowId(deviceId: string): string {
  return `${ROW_PREFIX}${deviceId}`;
}

/** The attribute of the control that opens a row's panel — where `Enter` means "open". */
const OPEN_ATTRIBUTE = 'data-device-open';

/** The attribute of the list itself — where `Ctrl/Cmd+A` selects its rows instead of the page's text. */
const LIST_ATTRIBUTE = 'data-device-list';

/** What has the keyboard focus now. */
function focused(): Element | null {
  return document.activeElement;
}

/**
 * The device of the row the focus is in — the row a keyboard shortcut acts on (plan 17, B-23) — or
 * `null` when the focus is not in a row. Read from the page at the moment of the key, never kept: a
 * focus remembered in state would outlive the row it was in.
 */
export function rowInFocus(): string | null {
  const row = focused()?.closest(`[id^="${ROW_PREFIX}"]`);

  return row ? row.id.slice(ROW_PREFIX.length) : null;
}

/** Whether the focus is where `Enter` opens a row — its name, or its checkbox — rather than a button of its own. */
export function openerInFocus(): boolean {
  const element = focused();

  return (
    rowInFocus() !== null &&
    element !== null &&
    (element.hasAttribute(OPEN_ATTRIBUTE) || element.matches('input[type="checkbox"]'))
  );
}

/** Whether the focus is inside the list of devices. */
export function listInFocus(): boolean {
  return focused()?.closest(`[${LIST_ATTRIBUTE}]`) != null;
}
