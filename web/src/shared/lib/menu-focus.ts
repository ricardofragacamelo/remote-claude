/**
 * For `onCloseAutoFocus` of a menu: an action that moved the focus — the rename field, a dialog —
 * keeps it, and the menu gives it back to its trigger only when nothing else took it.
 */
export function keepTakenFocus(event: Event): void {
  if (document.activeElement !== null && document.activeElement !== document.body) {
    event.preventDefault();
  }
}
