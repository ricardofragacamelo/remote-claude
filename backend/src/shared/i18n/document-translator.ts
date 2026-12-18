import type { i18n } from 'i18next';

import { createPushI18n } from './push-translator';

/** The languages a document is written in, and the one a language this build does not speak falls to. */
const LANGUAGES = ['en', 'pt-BR'] as const;
const FALLBACK = 'en';

/** One language of an `Accept-Language`, with its weight. */
interface Weighted {
  readonly tag: string;
  readonly q: number;
}

function weighted(part: string, index: number): Weighted & { readonly index: number } {
  const [tag = '', ...rest] = part.trim().split(';');
  const q = rest.map((param) => /^\s*q=([0-9.]+)\s*$/.exec(param)?.[1]).find(Boolean);
  return { tag: tag.trim().toLowerCase(), q: q === undefined ? 1 : Number(q), index };
}

/** The language of ours a tag means — `pt`, `pt-BR`, `pt-PT` are `pt-BR`; `en-*` is `en`. */
function ours(tag: string): string | null {
  const exact = LANGUAGES.find((language) => language.toLowerCase() === tag);
  if (exact !== undefined) {
    return exact;
  }
  const primary = tag.split('-')[0];
  return primary === 'pt' ? 'pt-BR' : primary === 'en' ? 'en' : null;
}

/**
 * The language of ours [acceptLanguage] prefers, by weight — `en` when none, or none of ours. What a
 * request's language is recorded as, too (plan 37, D-28).
 */
export function preferredLanguage(acceptLanguage: string | null | undefined): string {
  if (acceptLanguage === null || acceptLanguage === undefined || acceptLanguage.trim() === '') {
    return FALLBACK;
  }
  const preferred = acceptLanguage
    .split(',')
    .map(weighted)
    .filter((part) => part.tag !== '' && part.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const part of preferred) {
    const language = ours(part.tag);
    if (language !== null) {
      return language;
    }
  }
  return FALLBACK;
}

/**
 * The sibling of the push translator for documents (plan 33, D-03): the text of a file the backend
 * writes for a person — the header of an exported run, its report —, from the **same** catalogue, in
 * the language of the `Accept-Language` of who exports (S-11, S-12). Not a second catalogue.
 */
export class DocumentTranslator {
  constructor(private readonly instance: i18n = createPushI18n()) {}

  /** The language [acceptLanguage] prefers among ours, by weight — `en` when none, or none of ours. */
  language(acceptLanguage: string | null): string {
    return preferredLanguage(acceptLanguage);
  }

  /** The sentence [key] in [language], interpolated by name; a language not ours falls to `en`. */
  t(language: string, key: string, params: Readonly<Record<string, string | number>> = {}): string {
    const lng = (LANGUAGES as readonly string[]).includes(language) ? language : FALLBACK;
    return this.instance.t(key, { lng, ...params });
  }
}
