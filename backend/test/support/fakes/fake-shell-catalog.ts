import type { ShellCatalog, TerminalSettingsRepository } from '@application/terminal';
import type { UserId } from '@domain/auth';
import type { ExecutableState, ShellProfile, TerminalSettings } from '@domain/terminal';

/** The account's shell of every fake catalog. */
export const ACCOUNT_BASH: ShellProfile = {
  name: 'bash',
  path: '/bin/bash',
  args: ['-l'],
  source: 'account',
};

/** A detected shell of the fake catalog. */
export const DETECTED_DASH: ShellProfile = {
  name: 'dash',
  path: '/usr/bin/dash',
  args: ['-l'],
  source: 'detected',
};

/** A `ShellCatalog` whose disk is a map a test writes. */
export class FakeShellCatalog implements ShellCatalog {
  private profiles: readonly ShellProfile[] = [ACCOUNT_BASH, DETECTED_DASH];
  private readonly states = new Map<string, ExecutableState>();
  readonly probed: string[] = [];

  async builtIn(): Promise<readonly ShellProfile[]> {
    return Promise.resolve(this.profiles);
  }

  async stateOf(path: string): Promise<ExecutableState> {
    this.probed.push(path);
    return Promise.resolve(this.states.get(path) ?? 'missing');
  }

  withBuiltIn(profiles: readonly ShellProfile[]): this {
    this.profiles = profiles;
    return this;
  }

  withExecutable(path: string, state: ExecutableState = 'executable'): this {
    this.states.set(path, state);
    return this;
  }
}

/** `terminal_settings`, in memory. */
export class InMemoryTerminalSettingsRepository implements TerminalSettingsRepository {
  readonly rows = new Map<string, { settings: TerminalSettings; at: Date }>();

  async find(userId: UserId): Promise<TerminalSettings | null> {
    return Promise.resolve(this.rows.get(userId.value)?.settings ?? null);
  }

  async save(userId: UserId, settings: TerminalSettings, at: Date): Promise<void> {
    this.rows.set(userId.value, { settings, at });
    return Promise.resolve();
  }
}
