import { logger } from '@/shared/logging/logger';

/**
 * Hands a file the page holds to the browser's download — a `blob:` address the page made itself,
 * never an address of the API, which would need the credential in it (07 · D-16) — and lets the
 * address go once the click has been handed over.
 *
 * Shared by every screen that exports what the backend wrote (the logs of plan 18, the usage of
 * plan 16).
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

/** The name in a `content-disposition`, or `null` when it carries none — the encoded one first. */
export function dispositionName(header: string | null): string | null {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header ?? '')?.[1];

  try {
    if (encoded !== undefined) {
      return decodeURIComponent(encoded);
    }
  } catch (error) {
    // Not a name the browser can decode: the plain one says the same, in ASCII.
    logger.debug({ op: 'download.name', err: String(error) }, 'file name undecodable');
  }

  return /filename="([^"]+)"/i.exec(header ?? '')?.[1] ?? null;
}
