#!/usr/bin/env node
/**
 * Sets or removes translation keys in the web catalogues, `en` and `pt-BR` at once, from a patch
 * file — so a phase that adds forty keys does it in one reviewed step instead of forty hand edits.
 *
 * The patch is JSON: `{ "en": { "audit.error.entryPurged": "…" }, "pt-BR": { … } }`; a value of
 * `null` removes the key. The catalogues are written back formatted the way gate 1 expects.
 *
 * Usage: `pnpm i18n:set <patch.json>`
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

import * as prettier from 'prettier';

import { applyPatch } from './lib/i18n-set.mjs';
import { repoRoot } from './lib/paths.mjs';
import { fail, ok, title } from './lib/ui.mjs';

const LOCALES_DIR = path.join(repoRoot, 'web', 'src', 'shared', 'i18n', 'locales');
const LOCALES = ['en', 'pt-BR'];

async function main() {
  title('i18n — set keys');

  const patchPath = process.argv[2];
  if (patchPath === undefined) {
    fail('no patch given', 'usage: pnpm i18n:set <patch.json>');
    return 1;
  }

  const files = Object.fromEntries(
    LOCALES.map((locale) => [locale, path.join(LOCALES_DIR, `${locale}.json`)]),
  );
  const catalogues = Object.fromEntries(
    LOCALES.map((locale) => [locale, JSON.parse(fs.readFileSync(files[locale] ?? '', 'utf8'))]),
  );

  try {
    const patch = JSON.parse(fs.readFileSync(path.resolve(patchPath), 'utf8'));
    const { catalogues: next, changed } = applyPatch(catalogues, patch);

    for (const locale of LOCALES) {
      const file = files[locale] ?? '';
      const options = (await prettier.resolveConfig(file)) ?? {};
      const text = await prettier.format(`${JSON.stringify(next[locale], null, 2)}\n`, {
        ...options,
        filepath: file,
      });
      fs.writeFileSync(file, text);
    }

    ok(`${String(changed)} keys`, 'written to en and pt-BR');
    return 0;
  } catch (error) {
    fail('the patch was not applied', error instanceof Error ? error.message : String(error));
    return 1;
  }
}

process.exitCode = await main();
