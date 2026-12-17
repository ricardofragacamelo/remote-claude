import type { UserId } from '@domain/auth';
import {
  InstallationSettingChangedError,
  InstallationSettingFileOnlyError,
  InstallationSettingInvalidError,
  InstallationSettingNotFoundError,
  InstallationSettingOperatorRequiredError,
  InstallationSettingPreconditionError,
  InstallationSettingTrailUnavailableError,
  NOTHING_STORED,
  SETTING_VALUE_MAX_LENGTH,
  stateOf,
} from '@domain/installation-settings';
import type { SettingDefinition, SettingState, StoredSetting } from '@domain/installation-settings';
import type { Clock } from '@domain/shared';

import type { ConfiguredOperators } from '@application/auth';
import { SerialQueue } from '@application/shared';
import type {
  LiveConfiguration,
  SettingsCatalog,
  SettingsTrail,
  StoredSettings,
} from './ports/installation-settings.ports';

/** The section of the screen: every variable, and whether the caller may change them. */
export interface SettingsView {
  readonly canEdit: boolean;
  /** The backend was started with `--env-only`. */
  readonly tableIgnored: boolean;
  /** How many stored values wait for the next boot. */
  readonly pendingRestart: number;
  readonly settings: readonly SettingState[];
}

/** What the trail says the change was of: the installation has one configuration. */
const SUBJECT = 'installation';

/**
 * The configuration of the installation on the screen (ADR-033): everybody reads it, an operator
 * changes it, and a change is checked by the validator of the boot, written to the trail **before**
 * it is stored, and — for a `runtime` variable — put in force at once.
 *
 * Changes run one after the other, so a value is always checked against the last one stored: two
 * values that are only wrong together never both get in (S-60).
 */
export class InstallationSettingsUseCases {
  private readonly queue = new SerialQueue();

  constructor(
    private readonly catalog: SettingsCatalog,
    private readonly store: StoredSettings,
    private readonly live: LiveConfiguration,
    private readonly trail: SettingsTrail,
    private readonly operators: ConfiguredOperators,
    private readonly clock: Clock,
  ) {}

  async list(caller: UserId): Promise<SettingsView> {
    const rows = await this.store.all();
    const byKey = new Map(rows.map((row) => [row.key, row]));
    const settings = this.catalog.definitions.map((definition) =>
      this.stateOf(definition, byKey.get(definition.key) ?? null),
    );

    return {
      canEdit: this.operators.isOperator(caller),
      tableIgnored: this.live.tableIgnored,
      pendingRestart: settings.filter((setting) => setting.pending).length,
      settings,
    };
  }

  /**
   * Stores `value` for `key`.
   *
   * @throws {InstallationSettingOperatorRequiredError} the caller is not an operator
   * @throws {InstallationSettingNotFoundError} the variable is not in the catalogue
   * @throws {InstallationSettingFileOnlyError} the environment alone sets it
   * @throws {InstallationSettingPreconditionError} no revision was named
   * @throws {InstallationSettingInvalidError} the configuration would not be valid
   * @throws {InstallationSettingChangedError} another change got there first
   * @throws {InstallationSettingTrailUnavailableError} the trail did not record it
   */
  async change(
    caller: UserId,
    key: string,
    value: string,
    revision: string | null,
  ): Promise<SettingState> {
    const definition = this.editable(caller, key, revision);
    return this.queue.run(() => this.write(caller, definition, value.trim(), revision ?? ''));
  }

  /**
   * Removes the stored value of `key`, so the environment's applies again; with nothing stored, it
   * answers the same and records nothing.
   *
   * @throws the same as {@link change}, but the validator's
   */
  async reset(caller: UserId, key: string, revision: string | null): Promise<SettingState> {
    const definition = this.editable(caller, key, revision);
    return this.queue.run(() => this.remove(caller, definition, revision ?? ''));
  }

  private editable(caller: UserId, key: string, revision: string | null): SettingDefinition {
    if (!this.operators.isOperator(caller)) {
      throw new InstallationSettingOperatorRequiredError();
    }
    const definition = this.catalog.definitions.find((each) => each.key === key);
    if (definition === undefined) {
      throw new InstallationSettingNotFoundError(key);
    }
    if (definition.fileReason !== null) {
      throw new InstallationSettingFileOnlyError(key, definition.fileReason);
    }
    if (revision === null || revision === '' || revision === '*') {
      throw new InstallationSettingPreconditionError(key);
    }
    return definition;
  }

  private async write(
    caller: UserId,
    definition: SettingDefinition,
    value: string,
    revision: string,
  ): Promise<SettingState> {
    const { key } = definition;
    const { rows, current } = await this.storedOf(key);
    if (current?.value === value) {
      return this.stateOf(definition, current);
    }
    const stored = { ...storedMap(rows), [key]: value };
    this.checked(key, value, current, revision, stored);

    const at = this.clock.now();
    await this.record(caller, 'installationSetting.changed', definition, current, value, at);
    const outcome = await this.store.write({ key, value, by: caller.value, at }, revision);
    if (outcome.kind === 'changed') {
      throw new InstallationSettingChangedError(key, outcome.revision);
    }

    this.settled(definition, stored);
    return this.stateOf(definition, outcome.row);
  }

  /**
   * Refuses a value too long, a change that lost to another one — checked before the trail, so it
   * never says it happened — and a configuration the validator would not take.
   */
  private checked(
    key: string,
    value: string,
    current: StoredSetting | null,
    revision: string,
    stored: Readonly<Record<string, string>>,
  ): void {
    if (value.length > SETTING_VALUE_MAX_LENGTH) {
      throw new InstallationSettingInvalidError(key, {
        rule: 'max',
        max: SETTING_VALUE_MAX_LENGTH,
      });
    }
    const inForce = current?.revision ?? NOTHING_STORED;
    if (inForce !== revision) {
      throw new InstallationSettingChangedError(key, inForce);
    }
    const problem = this.live.problemOf(stored, key);
    if (problem !== null) {
      throw new InstallationSettingInvalidError(key, problem);
    }
  }

  private async remove(
    caller: UserId,
    definition: SettingDefinition,
    revision: string,
  ): Promise<SettingState> {
    const found = await this.storedOf(definition.key);
    const { rows, current } = found;
    const key = definition.key;
    if (current === null) {
      return this.stateOf(definition, null);
    }
    if (current.revision !== revision) {
      throw new InstallationSettingChangedError(key, current.revision);
    }

    await this.record(
      caller,
      'installationSetting.reset',
      definition,
      current,
      null,
      this.clock.now(),
    );
    const outcome = await this.store.remove(key, revision);
    if (typeof outcome === 'object') {
      throw new InstallationSettingChangedError(key, outcome.revision);
    }

    const stored = storedMap(rows);
    delete stored[key];
    this.settled(definition, stored);
    return this.stateOf(definition, null);
  }

  /** Every stored row, and the one of `key`. */
  private async storedOf(
    key: string,
  ): Promise<{ rows: StoredSetting[]; current: StoredSetting | null }> {
    const rows = await this.store.all();
    return { rows, current: rows.find((row) => row.key === key) ?? null };
  }

  /** The row of `key` changed: its refusal at boot is gone, and a `runtime` value is in force. */
  private settled(definition: SettingDefinition, stored: Record<string, string>): void {
    this.live.clearRejection(definition.key);
    if (definition.apply === 'runtime') {
      this.live.applyRuntime(stored);
    }
  }

  private async record(
    caller: UserId,
    kind: 'installationSetting.changed' | 'installationSetting.reset',
    definition: SettingDefinition,
    current: StoredSetting | null,
    to: string | null,
    at: Date,
  ): Promise<void> {
    const from = current?.value ?? this.live.inEffectOf(definition.key) ?? null;
    try {
      await this.trail.execute({
        userId: caller,
        kind,
        subjectId: SUBJECT,
        subjectLabel: definition.key,
        details: { key: definition.key, apply: definition.apply, from, to },
        at,
      });
    } catch (error) {
      throw new InstallationSettingTrailUnavailableError(error);
    }
  }

  private stateOf(definition: SettingDefinition, stored: StoredSetting | null): SettingState {
    return stateOf({
      definition,
      commandLine: this.live.commandLineOf(definition.key),
      environment: this.live.environmentOf(definition.key),
      stored,
      tableIgnored: this.live.tableIgnored,
      inEffect: this.live.inEffectOf(definition.key),
      rejectedAtBoot: this.live.rejectedAtBootOf(definition.key),
    });
  }
}

function storedMap(rows: readonly StoredSetting[]): Record<string, string> {
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}
