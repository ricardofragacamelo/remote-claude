import type { ZodType } from 'zod';

import type { SettingDefinition } from '@domain/installation-settings';

import type { CatalogLine } from './catalog-lines';
import { describeSetting } from './describe-setting';

/** A variable of an engine's extension: where it goes in the order of `.env.example`. */
export interface EngineCatalogLine extends CatalogLine {
  /** The variable it follows in `.env.example`. */
  readonly after: string;
}

/**
 * What an engine's extension adds to the screen (ADR-033): its variables, where they go, the schema
 * that validates them, and the values of those the core does not read for it.
 */
export interface EngineSettingsDeclaration {
  readonly lines: readonly EngineCatalogLine[];
  readonly shape: Readonly<Record<string, ZodType>>;
  /** What the environment says of the variables of the engine no schema of the core lists. */
  read(): Readonly<Record<string, string | undefined>>;
}

/** The variable in the vocabulary of the catalogues of text: `RC_WORKFLOW_MAX_TIMEOUT` → `workflowMaxTimeout`. */
export function settingIdOf(key: string): string {
  return key
    .replace(/^RC_/, '')
    .toLowerCase()
    .replace(/_([a-z0-9])/g, (_match, letter: string) => letter.toUpperCase());
}

function definitionOf(
  line: CatalogLine,
  engine: string | null,
  schema: ZodType | undefined,
): SettingDefinition {
  return {
    key: line.key,
    id: settingIdOf(line.key),
    group: line.group,
    engine,
    apply: line.apply,
    fileReason: line.fileReason,
    secret: line.secret,
    ...describeSetting(schema),
  };
}

/**
 * Every variable, in the order of `.env.example`: the core's, with each engine's put after the
 * variable it names. An engine line that names a variable nobody declared goes last, so it is never
 * lost — the catalogue test fails on it.
 */
export function buildCatalog(
  core: readonly CatalogLine[],
  coreShape: Readonly<Record<string, ZodType>>,
  engines: readonly { readonly engine: string; readonly settings?: EngineSettingsDeclaration }[],
): SettingDefinition[] {
  const definitions = core.map((line) => definitionOf(line, null, coreShape[line.key]));
  for (const { engine, settings } of engines) {
    for (const line of settings?.lines ?? []) {
      const at = definitions.findIndex((each) => each.key === line.after);
      const definition = definitionOf(line, engine, settings?.shape[line.key]);
      definitions.splice(at < 0 ? definitions.length : at + 1, 0, definition);
    }
  }
  return definitions;
}
