/**
 * A text parameter of a route's search: a non-blank string, trimmed — `undefined` for anything else.
 * A number counts as its digits: the router reads `?q=8`, typed by hand, as the number 8, and "8" is
 * a fine thing to search for. Shared by every screen whose filters live in the address.
 */
export function searchText(value: unknown): string | undefined {
  const raw = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;

  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : undefined;
}
