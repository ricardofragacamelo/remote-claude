import type { LiveConfiguration } from '@application/installation-settings';
import type { SettingDefinition, SettingProblem } from '@domain/installation-settings';

import type { BootSettings, ConfigurationValidator } from './boot-settings';
import { keysOfProblem, layered } from './boot-settings';

/** Builds the configuration from raw values — `loadConfig`, with the engines of this backend. */
export type ConfigurationLoader<T> = (raw: Readonly<Record<string, string | undefined>>) => T;

/** Called with the `runtime` variables whose value in force just changed, and their values before. */
export type RuntimeListener = (
  keys: readonly string[],
  before: Readonly<Record<string, string | undefined>>,
) => void;

type Raw = Record<string, string | undefined>;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Writes `source` into `target` leaf by leaf, keeping every object and array where it is: a module
 * that holds a piece of the configuration sees the new value without being told.
 */
export function assignInPlace(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
): void {
  for (const [key, value] of Object.entries(source)) {
    const current = target[key];
    if (isPlainObject(current) && isPlainObject(value)) {
      assignInPlace(current, value);
    } else if (Array.isArray(current) && Array.isArray(value)) {
      current.splice(0, current.length, ...(value as unknown[]));
    } else if (current !== value) {
      target[key] = value;
    }
  }
}

/** The rule of a problem of `key` itself, read against what the catalogue knows of the value. */
function ruleOf(definition: SettingDefinition, value: string, problem: string): SettingProblem {
  const related = keysOfProblem(problem).find((each) => each !== definition.key);
  if (related !== undefined) {
    return { rule: 'relation', related };
  }
  if (definition.kind === 'option' && !definition.options.includes(value)) {
    return { rule: 'option' };
  }
  return (definition.kind === 'number' ? boundOf(definition, value) : null) ?? { rule: 'format' };
}

/** A number below the floor or above the ceiling of its schema; `null` when it is neither. */
function boundOf(definition: SettingDefinition, value: string): SettingProblem | null {
  const number = value === '' ? Number.NaN : Number(value);
  if (!Number.isFinite(number)) {
    return null;
  }
  if (definition.min !== null && number < definition.min) {
    return { rule: 'min', min: definition.min };
  }
  return definition.max !== null && number > definition.max
    ? { rule: 'max', max: definition.max }
    : null;
}

/**
 * The configuration of the process on the screen (ADR-033): the sources of this boot, the values in
 * force, the validator of the next boot, and the one place a `runtime` value is put in force — in the
 * very object every module was handed at boot.
 */
export class LiveSettings implements LiveConfiguration {
  private readonly inEffect: Raw;
  private readonly rejected: Map<string, string>;
  private readonly byKey: ReadonlyMap<string, SettingDefinition>;
  private readonly listeners: RuntimeListener[] = [];

  constructor(
    private readonly boot: BootSettings,
    catalog: readonly SettingDefinition[],
    private readonly config: object,
    private readonly validate: ConfigurationValidator,
    private readonly load: ConfigurationLoader<object>,
  ) {
    this.byKey = new Map(catalog.map((definition) => [definition.key, definition]));
    this.inEffect = layered(boot.environment, boot.accepted, boot.commandLine);
    this.rejected = new Map(boot.rejected);
  }

  get tableIgnored(): boolean {
    return this.boot.tableIgnored;
  }

  commandLineOf(key: string): string | undefined {
    return this.boot.commandLine[key];
  }

  environmentOf(key: string): string | undefined {
    return this.boot.environment[key];
  }

  inEffectOf(key: string): string | undefined {
    return this.inEffect[key];
  }

  rejectedAtBootOf(key: string): string | null {
    return this.rejected.get(key) ?? null;
  }

  clearRejection(key: string): void {
    this.rejected.delete(key);
  }

  /** Hears every change of a `runtime` value in force — the level of the logger, for one. */
  onRuntimeChange(listener: RuntimeListener): void {
    this.listeners.push(listener);
  }

  problemOf(stored: Readonly<Record<string, string>>, key: string): SettingProblem | null {
    const definition = this.byKey.get(key);
    const value = stored[key];
    if (definition === undefined || value === undefined) {
      return null;
    }
    const others = this.usable(stored, key);
    const before = new Set(this.validate(this.nextBoot(others)));
    const after = this.validate({ ...this.nextBoot(others), [key]: value });
    const fresh = after.filter((problem) => !before.has(problem));
    const own = fresh.find((problem) => keysOfProblem(problem)[0] === key);
    if (own !== undefined) {
      return ruleOf(definition, value, own);
    }
    const elsewhere = fresh.map((problem) => keysOfProblem(problem)[0]).find(Boolean);
    return elsewhere === undefined ? null : { rule: 'relation', related: elsewhere };
  }

  applyRuntime(stored: Readonly<Record<string, string>>): void {
    if (this.boot.tableIgnored) {
      return;
    }
    const usable = this.usable(stored, null);
    const raw: Raw = { ...this.inEffect };
    const changed: string[] = [];
    for (const definition of this.byKey.values()) {
      if (definition.apply !== 'runtime') continue;
      const { key } = definition;
      const next = this.boot.commandLine[key] ?? usable[key] ?? this.boot.environment[key];
      if (next !== raw[key]) changed.push(key);
      raw[key] = next;
    }
    if (changed.length === 0) {
      return;
    }
    assignInPlace(
      this.config as Record<string, unknown>,
      this.load(raw) as Record<string, unknown>,
    );
    const before = { ...this.inEffect };
    for (const key of changed) {
      this.inEffect[key] = raw[key];
    }
    for (const listener of this.listeners) {
      listener(changed, before);
    }
  }

  /** The stored values the next boot would use, but `key`'s: none set aside by this boot. */
  private usable(
    stored: Readonly<Record<string, string>>,
    key: string | null,
  ): Record<string, string> {
    return Object.fromEntries(
      Object.entries(stored).filter(
        ([each]) =>
          each !== key && !this.rejected.has(each) && this.byKey.get(each)?.fileReason === null,
      ),
    );
  }

  /** The raw configuration of a boot with these stored values and this command line. */
  private nextBoot(stored: Readonly<Record<string, string>>): Raw {
    return layered(this.boot.environment, stored, this.boot.commandLine);
  }
}
