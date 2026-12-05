/**
 * Sets and removes translation keys in the web catalogues — the logic of `pnpm i18n:set`.
 *
 * A key is a dotted path (`audit.error.entryPurged`); a value is the text, or `null` to remove the
 * key, and with it every parent object the removal left empty. A key whose parent is a string, or
 * whose own value is an object, is refused: replacing a subtree by a text — or a text by a subtree —
 * is a mistake of whoever wrote the patch, never something to do in silence.
 */

/**
 * @typedef {{ [key: string]: string | Catalogue }} Catalogue
 * @typedef {{ readonly [locale: string]: Readonly<Record<string, string | null>> }} Patch
 */

/**
 * The catalogue with `key` set to `value`, or removed when `value` is `null`. The input is not
 * changed.
 *
 * @param {Catalogue} catalogue
 * @param {string} key
 * @param {string | null} value
 * @returns {Catalogue}
 */
export function withKey(catalogue, key, value) {
  const parts = key.split('.');
  if (parts.some((part) => part.length === 0)) {
    throw new Error(`"${key}" is not a dotted key`);
  }

  return setIn(catalogue, parts, value, key);
}

/**
 * @param {Catalogue} node
 * @param {readonly string[]} parts
 * @param {string | null} value
 * @param {string} key
 * @returns {Catalogue}
 */
function setIn(node, parts, value, key) {
  const [head, ...rest] = /** @type {[string, ...string[]]} */ (parts);
  const current = node[head];

  if (rest.length === 0) {
    if (current !== undefined && typeof current !== 'string') {
      throw new Error(`"${key}" names a group of keys, not a text`);
    }
    if (value === null) {
      return without(node, head);
    }
    return { ...node, [head]: value };
  }

  if (typeof current === 'string') {
    throw new Error(`"${key}" goes through "${head}", which is a text`);
  }
  if (current === undefined && value === null) {
    return node;
  }

  const child = setIn(current ?? {}, rest, value, key);
  if (Object.keys(child).length === 0) {
    return without(node, head);
  }
  return { ...node, [head]: child };
}

/**
 * `node` without `key`.
 *
 * @param {Catalogue} node
 * @param {string} key
 * @returns {Catalogue}
 */
function without(node, key) {
  return Object.fromEntries(Object.entries(node).filter(([name]) => name !== key));
}

/**
 * Every locale of `patch` applied to its catalogue, key by key, in order.
 *
 * @param {Readonly<Record<string, Catalogue>>} catalogues by locale
 * @param {Patch} patch
 * @returns {{ catalogues: Record<string, Catalogue>, changed: number }}
 */
export function applyPatch(catalogues, patch) {
  /** @type {Record<string, Catalogue>} */
  const result = { ...catalogues };
  let changed = 0;

  for (const [locale, keys] of Object.entries(patch)) {
    const catalogue = result[locale];
    if (catalogue === undefined) {
      throw new Error(`there is no catalogue for "${locale}"`);
    }

    result[locale] = Object.entries(keys).reduce((next, [key, value]) => {
      changed += 1;
      return withKey(next, key, value);
    }, catalogue);
  }

  return { catalogues: result, changed };
}
