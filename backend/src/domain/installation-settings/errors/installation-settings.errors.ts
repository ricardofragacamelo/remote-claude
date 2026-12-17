import { DomainError } from '@domain/shared';

import type { FileReason } from '../value-objects/setting-definition.value-object';

/** How long a client waits before trying again while the trail is down. */
export const SETTINGS_TRAIL_RETRY_AFTER_SECONDS = 5;

/** The variable is not in the catalogue — `404`. */
export class InstallationSettingNotFoundError extends DomainError {
  readonly code = 'INSTALLATION_SETTING_NOT_FOUND';
  readonly messageKey = 'installationSettings.error.notFound';

  constructor(key: string) {
    super(`no variable of the environment is called ${key}`, { key });
  }
}

/** The variable is set by the environment alone (ADR-033) — `422`. */
export class InstallationSettingFileOnlyError extends DomainError {
  readonly code = 'INSTALLATION_SETTING_FILE_ONLY';
  readonly messageKey = 'installationSettings.error.fileOnly';

  constructor(key: string, reason: FileReason) {
    super(`${key} is set by the environment only (${reason})`, { key, reason });
  }
}

/** What the validator of the configuration found wrong with a value. */
export interface SettingProblem {
  readonly rule: 'format' | 'min' | 'max' | 'option' | 'relation';
  readonly min?: number;
  readonly max?: number;
  /** The other variable a `relation` is with. */
  readonly related?: string;
}

/** The configuration with this value would not be valid — `422`, and nothing is stored. */
export class InstallationSettingInvalidError extends DomainError {
  readonly code = 'INSTALLATION_SETTING_INVALID';
  readonly messageKey = 'installationSettings.error.invalid';

  constructor(
    key: string,
    readonly problem: SettingProblem,
  ) {
    super(`${key} refused by the validator of the configuration (${problem.rule})`, {
      key,
      ...problem,
    });
  }
}

/** Another change reached the variable after the revision the caller read — `412`. */
export class InstallationSettingChangedError extends DomainError {
  readonly code = 'INSTALLATION_SETTING_CHANGED';
  readonly messageKey = 'installationSettings.error.changed';

  constructor(key: string, revision: string) {
    super(`${key} changed after the revision the caller read`, { key, revision });
  }
}

/** A write or a reset with no `If-Match` — `428`. */
export class InstallationSettingPreconditionError extends DomainError {
  readonly code = 'PRECONDITION_REQUIRED';
  readonly messageKey = 'installationSettings.error.ifMatchRequired';

  constructor(key: string) {
    super(`a change of ${key} must name the revision it read`, { key });
  }
}

/** The caller is not an operator of this installation — `403`. Everybody reads; only they change. */
export class InstallationSettingOperatorRequiredError extends DomainError {
  readonly code = 'FORBIDDEN';
  readonly messageKey = 'installationSettings.error.operatorRequired';

  constructor() {
    super('only an operator of this installation may change its configuration', {});
  }
}

/** The trail did not record the change, so it did not happen — `503`. */
export class InstallationSettingTrailUnavailableError extends DomainError {
  readonly code = 'SERVICE_UNAVAILABLE';
  readonly messageKey = 'installationSettings.error.trailUnavailable';

  constructor(
    /** What the trail said. `override` because `Error` already declares a `cause`. */
    override readonly cause: unknown,
  ) {
    super('the trail could not record a change of the configuration; nothing changed', {
      retryAfterSeconds: SETTINGS_TRAIL_RETRY_AFTER_SECONDS,
    });
  }
}
