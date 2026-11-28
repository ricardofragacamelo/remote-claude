/**
 * The translation catalogues, compared.
 *
 * Three failures this catches, and each one ships silently otherwise: a key added to `en` and
 * forgotten in `pt-BR`, a key nobody uses any more, and a placeholder that exists in one
 * language and not in the other. The last is the nastiest — the sentence renders, with a hole
 * where the value should have been.
 *
 * See docs/architecture/shared/02-i18n.md.
 */

/**
 * Flattens a nested catalogue into dotted keys.
 *
 * @param {unknown} value
 * @param {string} [prefix]
 * @returns {Map<string, string>}
 */
export function flatten(value, prefix = '') {
  /** @type {Map<string, string>} */
  const flat = new Map();

  if (typeof value !== 'object' || value === null) {
    return flat;
  }

  for (const [key, entry] of Object.entries(value)) {
    const path = prefix === '' ? key : `${prefix}.${key}`;

    if (typeof entry === 'string') {
      flat.set(path, entry);
      continue;
    }

    for (const [nested, text] of flatten(entry, path)) {
      flat.set(nested, text);
    }
  }

  return flat;
}

/**
 * Reads an ARB catalogue as flat keys, dropping the `@`-prefixed metadata entries.
 *
 * @param {Record<string, unknown>} catalogue
 * @returns {Map<string, string>}
 */
export function fromArb(catalogue) {
  /** @type {Map<string, string>} */
  const flat = new Map();

  for (const [key, value] of Object.entries(catalogue)) {
    if (!key.startsWith('@') && typeof value === 'string') {
      flat.set(key, value);
    }
  }

  return flat;
}

/**
 * The placeholders a translation interpolates.
 *
 * Named, never positional: word order changes between languages, and a positional placeholder
 * cannot survive that.
 *
 * @param {string} text
 * @param {RegExp} pattern with one capture group for the name, and the `g` flag
 * @returns {Set<string>}
 */
export function paramsOf(text, pattern) {
  /** @type {Set<string>} */
  const params = new Set();

  for (const match of text.matchAll(pattern)) {
    const name = match[1];
    if (name !== undefined) {
      params.add(name.trim());
    }
  }

  return params;
}

/** `{{path}}`, the i18next form used on the web. */
export const MUSTACHE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/** `{path}`, the ICU form used by ARB. */
export const BRACE = /\{\s*([A-Za-z0-9_]+)\s*\}/g;

/**
 * @typedef {object} Catalogue
 * @property {string} locale
 * @property {Map<string, string>} entries
 */

/**
 * @typedef {object} Problem
 * @property {'missing' | 'extra' | 'params' | 'orphan' | 'untranslated' | 'undeclared' | 'help' | 'shared'} kind
 * @property {string} key
 * @property {string} detail
 */

/**
 * Compares a set of catalogues against the first one, which is the source of truth.
 *
 * @param {readonly Catalogue[]} catalogues `en` first
 * @param {RegExp} pattern placeholder syntax of this catalogue family
 * @returns {Problem[]}
 */
export function compareCatalogues(catalogues, pattern) {
  const [source, ...others] = catalogues;

  if (source === undefined) {
    return [];
  }

  /** @type {Problem[]} */
  const problems = [];

  for (const other of others) {
    for (const [key, text] of source.entries) {
      const translated = other.entries.get(key);

      if (translated === undefined) {
        problems.push({ kind: 'missing', key, detail: `absent from ${other.locale}` });
        continue;
      }

      const expected = [...paramsOf(text, pattern)].sort();
      const actual = [...paramsOf(translated, pattern)].sort();

      if (expected.join(',') !== actual.join(',')) {
        problems.push({
          kind: 'params',
          key,
          detail:
            `${source.locale} interpolates [${expected.join(', ')}], ` +
            `${other.locale} interpolates [${actual.join(', ')}]`,
        });
      }
    }

    for (const key of other.entries.keys()) {
      if (!source.entries.has(key)) {
        problems.push({ kind: 'extra', key, detail: `only in ${other.locale}` });
      }
    }
  }

  return problems;
}

/**
 * @typedef {object} Usage
 * @property {Set<string>} keys keys named in full
 * @property {Set<string>} prefixes prefixes of keys built at runtime, such as `connection.status.`
 */

/**
 * Keys nobody uses.
 *
 * A key reached through an interpolated name — `t(`connection.status.${status}`)` — is counted
 * as used for its whole prefix. Without that the check would report a screen's every state as
 * an orphan, which is the sort of noise that gets a gate turned off.
 *
 * @param {Iterable<string>} declared
 * @param {Usage} usage
 * @returns {Problem[]}
 */
export function findOrphans(declared, usage) {
  /** @type {Problem[]} */
  const problems = [];

  for (const key of declared) {
    if (usage.keys.has(key)) {
      continue;
    }

    if ([...usage.prefixes].some((prefix) => key.startsWith(prefix))) {
      continue;
    }

    problems.push({ kind: 'orphan', key, detail: 'declared, never used' });
  }

  return problems;
}

/** `t('a.b.c')` and `t("a.b.c")`, the static form. */
const STATIC_KEY = /\bt\(\s*['"]([A-Za-z0-9_.]+)['"]/g;

/** ``t(`a.b.${x}`)``, the interpolated form — it covers the whole prefix. */
const DYNAMIC_KEY = /\bt\(\s*`([A-Za-z0-9_.]*?)\$\{/g;

/**
 * What a TypeScript source names.
 *
 * @param {string} source
 * @returns {Usage}
 */
export function usageInTypeScript(source) {
  return {
    keys: new Set([...source.matchAll(STATIC_KEY)].map((match) => String(match[1]))),
    prefixes: new Set([...source.matchAll(DYNAMIC_KEY)].map((match) => String(match[1]))),
  };
}

/** `l10n.someKey` and `AppLocalizations.of(context).someKey` — the two ways a screen reads one. */
const DART_KEY = /(?:\bl10n|AppLocalizations\.of\([^)]*\))\.([A-Za-z0-9_]+)\b/g;

/**
 * What a Dart source names.
 *
 * There is no interpolated form here: ARB generates getters, so a key built at runtime would
 * not compile. That is the point of ARB over a lookup by string.
 *
 * @param {string} source
 * @returns {Usage}
 */
export function usageInDart(source) {
  return {
    keys: new Set([...source.matchAll(DART_KEY)].map((match) => String(match[1]))),
    prefixes: new Set(),
  };
}

/**
 * Merges what several sources name.
 *
 * @param {readonly Usage[]} usages
 * @returns {Usage}
 */
export function mergeUsage(usages) {
  return {
    keys: new Set(usages.flatMap((usage) => [...usage.keys])),
    prefixes: new Set(usages.flatMap((usage) => [...usage.prefixes])),
  };
}

/** A dotted, lower-camel key as it appears quoted in source. */
const LITERAL_KEY = /['"]([a-z][A-Za-z0-9]*(?:\.[a-z][A-Za-z0-9]*){2,})['"]/g;

/**
 * Keys a module names as plain strings.
 *
 * The backend sends `messageKey` and the client translates whatever arrives, so a key the
 * backend can emit is a key the catalogue has to carry — and it is used, even though no `t()`
 * call in the front end mentions it by name.
 *
 * @param {string} source
 * @returns {Usage}
 */
export function usageInLiterals(source) {
  return {
    keys: new Set([...source.matchAll(LITERAL_KEY)].map((match) => String(match[1]))),
    prefixes: new Set(),
  };
}

/**
 * `messageKey = 'a.b'` and `messageKey: 'a.b'` — the two ways the backend names what it sends — and
 * the same two of `fixKey`, the "what to do" an item of the health report carries beside its
 * `messageKey` (plan 18, B-06).
 */
const MESSAGE_KEY =
  /\b(?:messageKey|fixKey)\s*[:=]\s*['"]([a-z][A-Za-z0-9]*(?:\.[a-z][A-Za-z0-9]*)+)['"]/g;

/**
 * The `messageKey`s — and `fixKey`s — a source hands to a client.
 *
 * A domain error declares its key as a field, and the framework's own refusals as a table entry;
 * both reach a screen as the `messageKey` of an error envelope, with no `t()` anywhere near them. A
 * reason of the health report names its explanation and its fix the same way (plan 18, S-02).
 *
 * @param {string} source
 * @returns {Set<string>}
 */
export function emittedMessageKeys(source) {
  return new Set([...source.matchAll(MESSAGE_KEY)].map((match) => String(match[1])));
}

/**
 * Keys a client is sent and cannot translate.
 *
 * The orphan check reads the backend as *usage* of the catalogue, so it proves every key is
 * wanted — and says nothing of a key the backend sends that the catalogue never declared. That one
 * reaches the screen as its raw dotted name. Checked against the source language only: parity
 * already carries a key from `en` to every other one (plan 06, S-01).
 *
 * @param {ReadonlyMap<string, string>} declared the source catalogue
 * @param {Iterable<string>} emitted
 * @returns {Problem[]}
 */
export function findUntranslated(declared, emitted) {
  return absent(
    declared,
    emitted,
    'untranslated',
    'the backend sends it as a messageKey, and no catalogue translates it',
  );
}

/**
 * Keys a screen asks for by name that the catalogue never declared.
 *
 * `t('a.b.c')` with no `a.b.c` in the catalogue renders the dotted name, and nothing else in the
 * check would say so: the orphan check reads the other direction. Only the static form counts — a
 * key built at runtime covers a prefix, and a prefix is not a key (plan 06, S-84).
 *
 * @param {ReadonlyMap<string, string>} declared the source catalogue
 * @param {Iterable<string>} named keys named in full in a `t()` call
 * @returns {Problem[]}
 */
export function findUndeclared(declared, named) {
  return absent(
    declared,
    named,
    'undeclared',
    'a screen asks for it by name, and no catalogue declares it',
  );
}

/** The parts every screen frame's help panel reads, under the prefix the frame is given. */
export const HELP_PARTS = ['what', 'states', 'notRecorded'];

/**
 * The components that hold a screen's help and take its prefix as `help`: the screen frame, and the
 * help sheet of a screen that has no frame — the workbench.
 */
export const HELP_HOSTS = ['<ScreenFrame', '<HelpSheet'];

/**
 * The opening tag of each help host of a source — `<ScreenFrame …>`, `<HelpSheet …>` —, attributes
 * and all.
 *
 * Read by walking it rather than by a pattern: an attribute can hold JSX or an arrow function, and
 * their `>` is not the end of the tag. The end is the first `>` outside every `{…}`.
 *
 * @param {string} source
 * @returns {string[]}
 */
function screenFramesIn(source) {
  /** @type {string[]} */
  const tags = [];

  for (const host of HELP_HOSTS) {
    let from = source.indexOf(host);

    while (from !== -1) {
      let depth = 0;
      let at = from + host.length;

      for (; at < source.length; at += 1) {
        const char = source[at];
        if (char === '{') depth += 1;
        if (char === '}') depth -= 1;
        if (char === '>' && depth === 0) break;
      }

      tags.push(source.slice(from, at + 1));
      from = source.indexOf(host, at);
    }
  }

  return tags;
}

/** `help="a.b"` or `help='a.b'` — the one form the check can read. */
const HELP_LITERAL = /\bhelp=(?:"([A-Za-z0-9_.]+)"|'([A-Za-z0-9_.]+)')/;

/**
 * @typedef {object} ScreenHelp
 * @property {Set<string>} keys every key the help panels of a source read
 * @property {number} unreadable frames whose `help` is not a literal the check can read
 */

/**
 * What the screen frames of a source need from the catalogue.
 *
 * The frame builds the keys of its help panel from the prefix it is given — `<help>.what`,
 * `<help>.states`, `<help>.notRecorded` — so no `t('…')` names them, and without this the check
 * would call them unused, and never notice one missing (plan 06, S-94). A prefix given as anything
 * but a literal is a frame the check cannot vouch for, and is counted.
 *
 * @param {string} source
 * @returns {ScreenHelp}
 */
export function screenHelpIn(source) {
  /** @type {Set<string>} */
  const keys = new Set();
  let unreadable = 0;

  for (const tag of screenFramesIn(source)) {
    const match = HELP_LITERAL.exec(tag);
    const prefix = match?.[1] ?? match?.[2];

    if (prefix === undefined) {
      unreadable += 1;
      continue;
    }

    for (const part of HELP_PARTS) {
      keys.add(`${prefix}.${part}`);
    }
  }

  return { keys, unreadable };
}

/**
 * Keys a screen frame's help needs that the catalogue never declared.
 *
 * @param {ReadonlyMap<string, string>} declared the source catalogue
 * @param {Iterable<string>} needed
 * @returns {Problem[]}
 */
export function findMissingHelp(declared, needed) {
  return absent(
    declared,
    needed,
    'help',
    'a screen frame reads it for its help panel, and no catalogue declares it',
  );
}

/**
 * The keys of a list the catalogue lacks, each once and in a stable order.
 *
 * @param {ReadonlyMap<string, string>} declared
 * @param {Iterable<string>} keys
 * @param {'untranslated' | 'undeclared' | 'help'} kind
 * @param {string} detail
 * @returns {Problem[]}
 */
function absent(declared, keys, kind, detail) {
  return [...new Set(keys)]
    .filter((key) => !declared.has(key))
    .sort()
    .map((key) => ({ kind, key, detail }));
}

/**
 * A text the web and the app both show, written in the placeholder form of ARB — `{{name}}` read as
 * `{name}` — so the two families can be compared character by character.
 *
 * @param {string} text
 * @returns {string}
 */
export function asBraces(text) {
  return text.replace(MUSTACHE, (_match, /** @type {string} */ name) => `{${name.trim()}}`);
}

/**
 * @typedef {object} SharedLocale
 * @property {string} web the locale of the web catalogue — `pt-BR`
 * @property {string} app the locale of the app catalogue — `pt`
 */

/**
 * The texts the web and the app both show, compared across the two families (plan 10, B-03, D-04).
 *
 * The parity check above compares a family with itself; nothing compared the web with the app, and
 * "the same words on both ends" was a rule only a reviewer could keep. [map] declares which key of
 * the web is which key of the app; a key of the map that one end lacks, or a text that differs —
 * in any language — fails, naming both keys and both texts.
 *
 * @param {readonly Catalogue[]} web the web catalogues, flattened
 * @param {readonly Catalogue[]} app the app catalogues, read from ARB
 * @param {Readonly<Record<string, string>>} map web key → app key
 * @param {readonly SharedLocale[]} locales which locale of one family is which of the other
 * @returns {Problem[]}
 */
export function compareShared(web, app, map, locales) {
  return locales.flatMap(({ web: webLocale, app: appLocale }) => {
    const webEntries = web.find((each) => each.locale === webLocale)?.entries ?? new Map();
    const appEntries = app.find((each) => each.locale === appLocale)?.entries ?? new Map();

    return Object.entries(map).flatMap(([webKey, appKey]) =>
      sharedProblem(
        { locale: webLocale, key: webKey, text: webEntries.get(webKey) },
        { locale: appLocale, key: appKey, text: appEntries.get(appKey) },
      ),
    );
  });
}

/**
 * @typedef {object} SharedText
 * @property {string} locale
 * @property {string} key
 * @property {string | undefined} text
 */

/**
 * What is wrong with one pair of the map in one language, if anything.
 *
 * @param {SharedText} web
 * @param {SharedText} app
 * @returns {Problem[]}
 */
function sharedProblem(web, app) {
  const key = `${web.key} ↔ ${app.key}`;

  if (web.text === undefined || app.text === undefined) {
    const lacking = web.text === undefined ? `web ${web.locale}` : `app ${app.locale}`;
    return [{ kind: 'shared', key, detail: `${lacking} has no such key` }];
  }

  return asBraces(web.text) === app.text
    ? []
    : [
        {
          kind: 'shared',
          key,
          detail: `${web.locale} "${web.text}" ≠ ${app.locale} "${app.text}"`,
        },
      ];
}
