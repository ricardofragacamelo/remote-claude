import type { UserId } from '@domain/auth';
import type { TerminalSettings } from '@domain/terminal';

/**
 * Where a user's terminal settings live (plan 12, B-14, B-15) — the server, because the profiles
 * and shell integration change what the backend spawns, and so follow the user, not the browser
 * (plan 06, D-13).
 */
export interface TerminalSettingsRepository {
  /** The user's saved settings, or `null` for a user who never saved. */
  find(userId: UserId): Promise<TerminalSettings | null>;

  /** Replaces the user's settings — the last save wins. */
  save(userId: UserId, settings: TerminalSettings, at: Date): Promise<void>;
}

export const TERMINAL_SETTINGS_REPOSITORY = Symbol('TerminalSettingsRepository');
