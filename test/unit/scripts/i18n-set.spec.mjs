import { describe, expect, it } from 'vitest';

import { applyPatch, withKey } from '../../../scripts/lib/i18n-set.mjs';

describe('withKey', () => {
  it('sets a nested key, creating the groups it goes through', () => {
    expect(withKey({ a: { b: 'x' } }, 'a.c.d', 'y')).toEqual({ a: { b: 'x', c: { d: 'y' } } });
  });

  it('replaces a text and leaves the input as it was', () => {
    const input = { a: { b: 'x' } };
    expect(withKey(input, 'a.b', 'z')).toEqual({ a: { b: 'z' } });
    expect(input).toEqual({ a: { b: 'x' } });
  });

  it('removes a key, and the groups the removal left empty', () => {
    expect(withKey({ a: { b: { c: 'x' } }, d: 'y' }, 'a.b.c', null)).toEqual({ d: 'y' });
    expect(withKey({ a: { b: 'x', c: 'y' } }, 'a.b', null)).toEqual({ a: { c: 'y' } });
  });

  it('removing a key that is not there changes nothing', () => {
    expect(withKey({ a: 'x' }, 'b.c', null)).toEqual({ a: 'x' });
  });

  it('refuses to replace a group by a text, or to go through a text', () => {
    expect(() => withKey({ a: { b: 'x' } }, 'a', 'y')).toThrow(/group of keys/);
    expect(() => withKey({ a: 'x' }, 'a.b', 'y')).toThrow(/which is a text/);
  });

  it('refuses a key with an empty part', () => {
    expect(() => withKey({}, 'a..b', 'y')).toThrow(/not a dotted key/);
  });
});

describe('applyPatch', () => {
  it('applies every locale and counts the keys', () => {
    const { catalogues, changed } = applyPatch(
      { en: { a: 'x' }, 'pt-BR': { a: 'xis' } },
      { en: { b: 'y' }, 'pt-BR': { b: 'ípsilon', a: null } },
    );

    expect(catalogues).toEqual({ en: { a: 'x', b: 'y' }, 'pt-BR': { b: 'ípsilon' } });
    expect(changed).toBe(3);
  });

  it('refuses a locale that has no catalogue', () => {
    expect(() => applyPatch({ en: {} }, { fr: { a: 'x' } })).toThrow(/no catalogue for "fr"/);
  });
});
