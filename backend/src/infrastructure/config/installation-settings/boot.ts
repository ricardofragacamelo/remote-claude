import pg from 'pg';

import type { SettingDefinition } from '@domain/installation-settings';

import { ConfigurationError } from '@remote-claude/config';
import type { AppConfig, EngineEnvironment, RawEnvironment } from '../environment';
import { environmentSchema, loadConfig } from '../environment';
import { displayOnlyEnvironment, processEnvironment } from '../process-environment';
import { buildCatalog } from './catalog';
import { CORE_CATALOG } from './catalog-lines';
import type { BootSettings, ConfigurationValidator } from './boot-settings';
import { layered, resolveBootSettings } from './boot-settings';
import { settingsArgumentsOf } from './command-line';

/** Everything the boot learned about the configuration, before the container exists. */
export interface InstallationBoot {
  readonly catalog: readonly SettingDefinition[];
  readonly settings: BootSettings;
  /** The raw values of this boot — what `loadConfig` and each engine's settings are built from. */
  readonly raw: RawEnvironment;
}

/** The catalogue of this backend: the core's variables and every engine's, in order. */
export function catalogOf(engines: readonly EngineEnvironment[]): SettingDefinition[] {
  return buildCatalog(CORE_CATALOG, environmentSchema.shape, engines);
}

/** What the environment says of every variable of the catalogue. */
export function environmentOf(
  engines: readonly EngineEnvironment[],
): Record<string, string | undefined> {
  return Object.assign(
    { ...processEnvironment(), ...displayOnlyEnvironment() },
    ...engines.map((engine) => engine.settings?.read() ?? {}),
  ) as Record<string, string | undefined>;
}

/** `loadConfig`'s problems with a configuration — empty when it is valid. */
export function validatorOf(engines: readonly EngineEnvironment[]): ConfigurationValidator {
  return (raw) => {
    try {
      loadConfig(raw as RawEnvironment, engines);
      return [];
    } catch (error) {
      if (error instanceof ConfigurationError) {
        return [...error.problems];
      }
      throw error;
    }
  };
}

/** The configuration built from raw values, with this backend's engines. */
export function loaderOf(
  engines: readonly EngineEnvironment[],
): (raw: Readonly<Record<string, string | undefined>>) => AppConfig {
  return (raw) => loadConfig(raw as RawEnvironment, engines);
}

/**
 * Every row of `installation_settings`, read once, before the container exists — the table may not
 * be there yet on the first boot, which is a table with no rows. A database that does not answer
 * stops the boot, as it always did.
 */
export async function readStoredSettings(databaseUrl: string): Promise<Record<string, string>> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const exists = await client.query<{ table: string | null }>(
      "SELECT to_regclass('public.installation_settings')::text AS table",
    );
    if (exists.rows[0]?.table == null) {
      return {};
    }
    const rows = await client.query<{ key: string; value: string }>(
      'SELECT key, value FROM installation_settings',
    );
    return Object.fromEntries(rows.rows.map((row) => [row.key, row.value]));
  } finally {
    await client.end();
  }
}

/**
 * The configuration of this boot (ADR-033): the command line over the stored values over the
 * environment, with every stored value the validator refuses set aside.
 *
 * @throws {ConfigurationError} the command line or the environment are invalid
 */
export async function bootInstallation(
  argv: readonly string[],
  engines: readonly EngineEnvironment[],
  read: (databaseUrl: string) => Promise<Record<string, string>> = readStoredSettings,
): Promise<InstallationBoot> {
  const catalog = catalogOf(engines);
  const keys = new Set(catalog.map((definition) => definition.key));
  const args = settingsArgumentsOf(argv, (key) => keys.has(key));
  const environment = environmentOf(engines);
  const databaseUrl = args.set['DATABASE_URL'] ?? environment['DATABASE_URL'] ?? '';
  const settings = resolveBootSettings({
    catalog,
    environment,
    commandLine: args.set,
    stored: databaseUrl === '' ? {} : await read(databaseUrl),
    envOnly: args.envOnly,
    validate: validatorOf(engines),
  });
  return {
    catalog,
    settings,
    raw: layered(environment, settings.accepted, settings.commandLine) as RawEnvironment,
  };
}

/** DI token of the {@link InstallationBoot}. */
export const INSTALLATION_BOOT = Symbol('InstallationBoot');
