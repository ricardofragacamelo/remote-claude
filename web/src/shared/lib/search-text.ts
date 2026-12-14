/**
 * A text parameter of a route's search: a non-blank string, trimmed — `undefined` for anything else.
 * A number counts as its digits: the router reads `?q=8`, typed by hand, as the number 8, and "8" is
 * a fine thing to search for. Shared by every screen whose filters live in the address.
 */
export function searchText(value: unknown): string | undefined {
  const raw = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;

  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : undefined;
}

/**
 * A choice parameter of a route's search: one of `allowed` — `undefined` for anything else, so the
 * caller falls back to its default. Shared by every screen whose filters live in the address.
 */
export function searchChoice<T extends string>(
  value: unknown,
  allowed: readonly T[],
): T | undefined {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

/**
 * A place parameter of a route's search — a batch, an entry of a timeline: a whole number, zero or
 * more, as the router reads it or as typed — `undefined` for anything else.
 */
export function searchIndex(value: unknown): number | undefined {
  const raw = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value;
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 ? raw : undefined;
}
