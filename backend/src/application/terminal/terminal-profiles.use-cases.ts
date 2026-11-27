import type { UserId } from '@domain/auth';
import type { Clock } from '@domain/shared';
import {
  composeShellProfiles,
  DEFAULT_TERMINAL_SETTINGS,
  shellProfileViolations,
  TerminalProfileInvalidError,
  TerminalUnknownProfileError,
} from '@domain/terminal';
import type { ExecutableState, ShellProfile, TerminalSettings } from '@domain/terminal';
import type { ShellCatalog } from './ports/shell-catalog.port';
import type { TerminalSettingsRepository } from './ports/terminal-settings.repository';

/** What the settings screen shows: every profile the user can open, the default, and integration. */
export interface TerminalProfilesView {
  readonly profiles: readonly ShellProfile[];
  readonly defaultProfile: string | null;
  readonly shellIntegration: boolean;
}

/** The profile a `terminal.open` resolved to — what the spawn and `terminal.opened` say. */
export interface ResolvedShellProfile {
  readonly profile: string;
  readonly shell: string;
  readonly args: readonly string[];
  readonly shellIntegration: boolean;
}

/** The user's saved settings, or the defaults for one who never saved. */
async function settingsOf(
  repository: TerminalSettingsRepository,
  userId: UserId,
): Promise<TerminalSettings> {
  return (await repository.find(userId)) ?? DEFAULT_TERMINAL_SETTINGS;
}

/** What the machine offers right now, and what the user saved — read together. */
async function loadOf(
  catalog: ShellCatalog,
  repository: TerminalSettingsRepository,
  userId: UserId,
): Promise<{ builtIn: readonly ShellProfile[]; settings: TerminalSettings }> {
  const [builtIn, settings] = await Promise.all([
    catalog.builtIn(),
    settingsOf(repository, userId),
  ]);
  return { builtIn, settings };
}

/** The view of `settings`, over what the machine offers right now. */
function viewOf(
  builtIn: readonly ShellProfile[],
  settings: TerminalSettings,
): TerminalProfilesView {
  return {
    profiles: composeShellProfiles(builtIn, settings.custom),
    defaultProfile: settings.defaultProfile,
    shellIntegration: settings.shellIntegration,
  };
}

/** `GET /terminals/profiles` (plan 12, B-14, S-111). */
export class ReadTerminalProfilesUseCase {
  constructor(
    private readonly catalog: ShellCatalog,
    private readonly repository: TerminalSettingsRepository,
  ) {}

  async execute(userId: UserId): Promise<TerminalProfilesView> {
    const { builtIn, settings } = await loadOf(this.catalog, this.repository, userId);

    return viewOf(builtIn, settings);
  }
}

/**
 * `PUT /terminals/profiles` (plan 12, B-14, B-15, S-113, S-116): every custom path asked of the disk
 * once, every rule checked, and only a list that breaks none is saved — the last save wins, and
 * saving the same list twice leaves the same state.
 */
export class SaveTerminalProfilesUseCase {
  constructor(
    private readonly catalog: ShellCatalog,
    private readonly repository: TerminalSettingsRepository,
    private readonly clock: Clock,
  ) {}

  /** @throws {TerminalProfileInvalidError} with every offending field in `details` */
  async execute(userId: UserId, settings: TerminalSettings): Promise<TerminalProfilesView> {
    const builtIn = await this.catalog.builtIn();
    const states = new Map<string, ExecutableState>(
      await Promise.all(
        [...new Set(settings.custom.map((profile) => profile.path))].map(
          async (path) => [path, await this.catalog.stateOf(path)] as const,
        ),
      ),
    );

    const violations = shellProfileViolations(settings, builtIn, states);
    if (violations.length > 0) {
      throw new TerminalProfileInvalidError(violations);
    }

    await this.repository.save(userId, settings, this.clock.now());

    return viewOf(builtIn, settings);
  }
}

/**
 * Which shell a `terminal.open` starts (plan 12, B-14, S-31, S-112, S-114).
 *
 * - A named profile must be one of the user's — otherwise `terminal.error.unknownProfile`; a custom
 *   one is checked against the disk again, since it was valid when saved, not necessarily now.
 * - No name: the user's default; with none saved, or one gone from the list or from the disk, the
 *   account's own shell — and the result says which profile it was.
 */
export class ResolveTerminalProfileUseCase {
  constructor(
    private readonly catalog: ShellCatalog,
    private readonly repository: TerminalSettingsRepository,
  ) {}

  /**
   * @throws {TerminalUnknownProfileError} a name that is none of the user's profiles
   * @throws {TerminalProfileInvalidError} a named custom profile whose executable is gone
   */
  async execute(userId: UserId, named: string | undefined): Promise<ResolvedShellProfile> {
    const { builtIn, settings } = await loadOf(this.catalog, this.repository, userId);
    const { profiles } = viewOf(builtIn, settings);
    const resolved = (profile: ShellProfile): ResolvedShellProfile => ({
      profile: profile.name,
      shell: profile.path,
      args: profile.args,
      shellIntegration: settings.shellIntegration,
    });

    if (named !== undefined) {
      const profile = profiles.find((candidate) => candidate.name === named);
      if (profile === undefined) {
        throw new TerminalUnknownProfileError(named);
      }
      await this.assertStillExecutable(profile);
      return resolved(profile);
    }

    // `builtIn` always opens with the account's shell (the catalog's own promise), so the fallback
    // of every unusable default below is the first profile of the list.
    const account = profiles[0] as ShellProfile;
    const preferred = profiles.find((candidate) => candidate.name === settings.defaultProfile);

    if (preferred === undefined || !(await this.isUsable(preferred))) {
      return resolved(account);
    }

    return resolved(preferred);
  }

  private async isUsable(profile: ShellProfile): Promise<boolean> {
    return (
      profile.source !== 'custom' || (await this.catalog.stateOf(profile.path)) === 'executable'
    );
  }

  private async assertStillExecutable(profile: ShellProfile): Promise<void> {
    if (profile.source !== 'custom') {
      return;
    }

    const state = await this.catalog.stateOf(profile.path);
    if (state !== 'executable') {
      throw new TerminalProfileInvalidError([{ field: 'profile', rule: state }]);
    }
  }
}
