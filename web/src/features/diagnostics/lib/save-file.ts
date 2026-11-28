/**
 * Hands a file the page holds to the browser's download — a `blob:` address the page made itself,
 * never an address of the API, which would need the credential in it (07 · D-16) — and lets the
 * address go once the click has been handed over.
 */
export function saveFile(blob: Blob, name: string): void {
  const address = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = address;
  anchor.download = name;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.append(anchor);

  try {
    anchor.click();
  } finally {
    anchor.remove();
    setTimeout(() => {
      URL.revokeObjectURL(address);
    }, 0);
  }
}
