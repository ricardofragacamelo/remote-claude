import { describe, expect, it } from 'vitest';

import {
  ReadTerminalProfilesUseCase,
  ResolveTerminalProfileUseCase,
  SaveTerminalProfilesUseCase,
} from '@application/terminal';
import { UserId } from '@domain/auth';
import { TerminalProfileInvalidError, TerminalUnknownProfileError } from '@domain/terminal';
import {
  ACCOUNT_BASH,
  DETECTED_DASH,
  FakeShellCatalog,
  InMemoryTerminalSettingsRepository,
} from '../../../support/fakes/fake-shell-catalog';
import { FixedClock } from '../../../support/fakes/fixed-clock';

const OWNER = UserId.create('auth|owner');
const NOW = new Date('2026-11-26T12:00:00.000Z');
const NU = { name: 'nu', path: '/opt/nu/bin/nu', args: ['--login'] };

function setUp() {
  const catalog = new FakeShellCatalog();
  const repository = new InMemoryTerminalSettingsRepository();
  return {
    catalog,
    repository,
    read: new ReadTerminalProfilesUseCase(catalog, repository),
    save: new SaveTerminalProfilesUseCase(catalog, repository, new FixedClock(NOW)),
    resolve: new ResolveTerminalProfileUseCase(catalog, repository),
  };
}

describe('ReadTerminalProfilesUseCase — plan 12, B-14, S-111', () => {
  it('answers the built-in profiles and the defaults for a user who never saved', async () => {
    const { read } = setUp();

    expect(await read.execute(OWNER)).toEqual({
      profiles: [ACCOUNT_BASH, DETECTED_DASH],
      defaultProfile: null,
      shellIntegration: true,
    });
  });

  it('adds the saved custom profiles, the default and the integration switch', async () => {
    const { read, repository } = setUp();
    await repository.save(
      OWNER,
      { custom: [NU], defaultProfile: 'nu', shellIntegration: false },
      NOW,
    );

    expect(await read.execute(OWNER)).toEqual({
      profiles: [ACCOUNT_BASH, DETECTED_DASH, { ...NU, source: 'custom' }],
      defaultProfile: 'nu',
      shellIntegration: false,
    });
  });
});

describe('SaveTerminalProfilesUseCase — plan 12, B-14, S-113, S-116', () => {
  it('saves a valid list, at the clock, and answers the new view', async () => {
    const { save, catalog, repository } = setUp();
    catalog.withExecutable(NU.path);

    const view = await save.execute(OWNER, {
      custom: [NU],
      defaultProfile: 'nu',
      shellIntegration: true,
    });

    expect(view.profiles.at(-1)).toEqual({ ...NU, source: 'custom' });
    expect(repository.rows.get(OWNER.value)).toEqual({
      settings: { custom: [NU], defaultProfile: 'nu', shellIntegration: true },
      at: NOW,
    });
  });

  it('refuses, with every field in details, and saves nothing', async () => {
    const { save, repository } = setUp();

    const refusal = await save
      .execute(OWNER, {
        custom: [
          { ...NU, path: 'nu' },
          { ...NU, name: 'nu2' },
        ],
        defaultProfile: 'fish',
        shellIntegration: true,
      })
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(TerminalProfileInvalidError);
    expect((refusal as TerminalProfileInvalidError).details).toEqual([
      { field: 'custom[0].path', rule: 'notAbsolute' },
      { field: 'custom[1].path', rule: 'missing' },
      { field: 'defaultProfile', rule: 'unknown' },
    ]);
    expect(repository.rows.size).toBe(0);
  });

  it('probes each distinct path once', async () => {
    const { save, catalog } = setUp();
    catalog.withExecutable(NU.path);

    await save.execute(OWNER, {
      custom: [NU, { ...NU, name: 'nu-plain', args: [] }],
      defaultProfile: null,
      shellIntegration: true,
    });

    expect(catalog.probed).toEqual([NU.path]);
  });

  it('saving the same list twice leaves the same state — S-116', async () => {
    const { save, read, catalog } = setUp();
    catalog.withExecutable(NU.path);
    const list = { custom: [NU], defaultProfile: 'nu', shellIntegration: false };

    const first = await save.execute(OWNER, list);
    const second = await save.execute(OWNER, list);

    expect(second).toEqual(first);
    expect(await read.execute(OWNER)).toEqual(first);
  });
});

describe('ResolveTerminalProfileUseCase — plan 12, B-14', () => {
  it('opens the account shell when nothing is named and nothing is saved — S-112', async () => {
    const { resolve } = setUp();

    expect(await resolve.execute(OWNER, undefined)).toEqual({
      profile: 'bash',
      shell: '/bin/bash',
      args: ['-l'],
      shellIntegration: true,
    });
  });

  it("opens the user's default when nothing is named — S-112", async () => {
    const { resolve, repository } = setUp();
    await repository.save(
      OWNER,
      { custom: [], defaultProfile: 'dash', shellIntegration: false },
      NOW,
    );

    expect(await resolve.execute(OWNER, undefined)).toEqual({
      profile: 'dash',
      shell: '/usr/bin/dash',
      args: ['-l'],
      shellIntegration: false,
    });
  });

  it('falls back to the account shell when the default custom one left the disk — S-114', async () => {
    const { resolve, repository } = setUp();
    await repository.save(
      OWNER,
      { custom: [NU], defaultProfile: 'nu', shellIntegration: true },
      NOW,
    );

    expect((await resolve.execute(OWNER, undefined)).profile).toBe('bash');
  });

  it('falls back to the account shell when the default is no longer in the list — S-114', async () => {
    const { resolve, repository, catalog } = setUp();
    catalog.withBuiltIn([ACCOUNT_BASH]);
    await repository.save(
      OWNER,
      { custom: [], defaultProfile: 'dash', shellIntegration: true },
      NOW,
    );

    expect((await resolve.execute(OWNER, undefined)).profile).toBe('bash');
  });

  it('opens a usable custom default', async () => {
    const { resolve, repository, catalog } = setUp();
    catalog.withExecutable(NU.path);
    await repository.save(
      OWNER,
      { custom: [NU], defaultProfile: 'nu', shellIntegration: true },
      NOW,
    );

    expect(await resolve.execute(OWNER, undefined)).toMatchObject({
      profile: 'nu',
      shell: NU.path,
      args: NU.args,
    });
  });

  it('opens a named built-in profile without asking the disk again', async () => {
    const { resolve, catalog } = setUp();

    expect((await resolve.execute(OWNER, 'dash')).shell).toBe('/usr/bin/dash');
    expect(catalog.probed).toEqual([]);
  });

  it('refuses a name that is none of the user profiles — S-31', async () => {
    const { resolve } = setUp();

    await expect(resolve.execute(OWNER, 'fish')).rejects.toThrow(TerminalUnknownProfileError);
  });

  it('refuses a named custom profile whose executable is gone, saying how — D-13', async () => {
    const { resolve, repository, catalog } = setUp();
    catalog.withExecutable(NU.path, 'notExecutable');
    await repository.save(
      OWNER,
      { custom: [NU], defaultProfile: null, shellIntegration: true },
      NOW,
    );

    const refusal = await resolve.execute(OWNER, 'nu').catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(TerminalProfileInvalidError);
    expect((refusal as TerminalProfileInvalidError).details).toEqual([
      { field: 'profile', rule: 'notExecutable' },
    ]);
  });

  it('opens a named custom profile still on the disk', async () => {
    const { resolve, repository, catalog } = setUp();
    catalog.withExecutable(NU.path);
    await repository.save(
      OWNER,
      { custom: [NU], defaultProfile: null, shellIntegration: true },
      NOW,
    );

    expect((await resolve.execute(OWNER, 'nu')).shell).toBe(NU.path);
  });
});
