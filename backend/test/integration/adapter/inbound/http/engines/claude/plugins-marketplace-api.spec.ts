import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';

import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../../support/containers/postgres';
import {
  createGitMarketplaceFixture,
  marketplaceManifestJson,
  pluginManifestJson,
} from '../../../../../../support/fixtures/git-marketplace-fixture';
import type { GitMarketplaceFixture } from '../../../../../../support/fixtures/git-marketplace-fixture';
import { startIdentityServer } from '../../../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../../../support/app/test-app';
import type { TestApp } from '../../../../../../support/app/test-app';

const OTHER = 'auth|plugins-marketplace-other';
const ROUTE = '/engines/claude/plugins/marketplace';

/**
 * `/engines/claude/plugins/marketplaces…` and the marketplace routes of
 * `/engines/claude/plugins…` (plan 13, B-47) — over a real local git repository, never the network
 * (D-19's discipline, carried to the one feature of this plan that actually clones something).
 */
describe('/engines/claude/plugins — marketplaces, plan 13, B-47', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let other: string;
  let fixture: GitMarketplaceFixture;
  let unreachable: string;
  let pluginDownloadDir: string;
  // Plan 29: a second marketplace whose entries point at another local repository.
  let outer: GitMarketplaceFixture;
  let external: GitMarketplaceFixture;
  let externalUrl: string;
  let outside: string;
  let firstSha: string;
  let secondSha: string;
  let revision = 0;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    fixture = createGitMarketplaceFixture();
    fixture.commit({
      '.claude-plugin/marketplace.json': marketplaceManifestJson('acme', [
        { name: 'my-plugin', source: 'plugins/my-plugin', description: 'A fixture plugin' },
        {
          name: 'unsupported',
          source: { type: 'git', url: 'https://example.invalid/another-repo.git' },
          description: 'points at another repo',
        },
      ]),
      'plugins/my-plugin/.claude-plugin/plugin.json': pluginManifestJson('my-plugin'),
      'plugins/my-plugin/commands/deploy.md': '# deploy',
    });
    // A path with nothing at it: `git clone` of it fails exactly like a real unreachable remote
    // would, with no network needed to prove it (D-19's discipline).
    unreachable = `${fixture.url}-does-not-exist`;

    // The other repository (plan 29): a plugin at its root, one in `plugins/ext`, a folder with no
    // manifest, and a symlink out of it — then one more commit, so it has moved past the first.
    outside = mkdtempSync(path.join(tmpdir(), 'rc-marketplace-outside-'));
    external = createGitMarketplaceFixture();
    externalUrl = `file://${external.url}`;
    symlinkSync(outside, path.join(external.url, 'escape'));
    firstSha = external.commit({
      '.claude-plugin/plugin.json': pluginManifestJson('ext-root-own-name'),
      'plugins/ext/.claude-plugin/plugin.json': pluginManifestJson('ext-folder'),
      'plugins/ext/commands/deploy.md': '# deploy',
      'bare/README.md': '# no manifest here',
    });
    secondSha = external.commit({ 'plugins/ext/commands/rollback.md': '# rollback' });
    outer = createGitMarketplaceFixture();
    publishOuter(firstSha);

    const allowlist = writeTestAllowlist(
      [SUBJECT, OTHER],
      [
        { name: 'acme', url: fixture.url },
        { name: 'ghost-source', url: unreachable },
        { name: 'outer', url: outer.url },
      ],
    );
    harness = await startTestApp(database.url, identity, undefined, allowlist);
    token = await identity.accessToken({ subject: SUBJECT });
    other = await identity.accessToken({ subject: OTHER });
    // Captured once the app (and `testEnvironment()` inside it) has set it — every install this
    // suite makes lands under here, deterministically by (user, marketplace, plugin).
    pluginDownloadDir = process.env['RC_PLUGIN_DOWNLOAD_DIR'] ?? '';
  });

  afterAll(async () => {
    rmSync(outside, { recursive: true, force: true });
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(async () => {
    await harness.app
      .get<PersistenceContext>(PERSISTENCE_CONTEXT)
      .db.execute('DELETE FROM claude_plugins');
    // The DB alone is not enough: a deterministic install path left over from the previous test
    // would make the next one's `commit()` (a plain `fs.rename` into a fresh destination) fail on
    // a directory that already has content — a test-isolation concern, never a production one
    // (`RemovePluginUseCase` always deletes the directory together with the row).
    rmSync(pluginDownloadDir, { recursive: true, force: true });
    mkdirSync(pluginDownloadDir, { recursive: true });
  });

  const http = (): request.Agent => request(harness.app.getHttpServer());
  const asAuth = (req: request.Test, as = token): request.Test =>
    req.set('authorization', `Bearer ${as}`);
  const get = (route: string, as = token) => asAuth(http().get(route), as);
  const post = (route: string, body: object, as = token) =>
    asAuth(http().post(route), as).send(body);
  const del = (route: string, as = token) => asAuth(http().delete(route), as);

  /**
   * Commits the outer marketplace's catalogue with `ext-subdir` fixed at [subdirSha] — a fresh
   * commit every time, even with the same entries, so a test can move the marketplace without
   * touching an entry (S-37).
   */
  function publishOuter(subdirSha: string): string {
    revision += 1;
    const subdir = (extra: object) => ({ source: 'git-subdir', url: externalUrl, ...extra });
    return outer.commit({
      '.claude-plugin/marketplace.json': JSON.stringify({
        name: 'outer',
        revision,
        plugins: [
          { name: 'local-one', source: 'plugins/local-one' },
          { name: 'ext-subdir', source: subdir({ path: 'plugins/ext', sha: subdirSha }) },
          { name: 'ext-root', source: { source: 'url', url: externalUrl, sha: firstSha } },
          { name: 'ext-ref', source: subdir({ path: 'plugins/ext', ref: 'main' }) },
          { name: 'ext-head', source: subdir({ path: 'plugins/ext' }) },
          { name: 'ext-escape', source: subdir({ path: 'escape', sha: firstSha }) },
          { name: 'ext-bare', source: subdir({ path: 'bare', sha: firstSha }) },
          { name: 'ext-gone', source: { source: 'url', url: `${externalUrl}-missing` } },
          {
            name: 'ext-lost-sha',
            source: { source: 'url', url: externalUrl, sha: '1'.repeat(40) },
          },
          { name: 'ext-github', source: { source: 'github', repo: 'owner/name', ref: 'v1' } },
          { name: 'ext-http', source: { source: 'url', url: 'http://example.invalid/r.git' } },
          { name: 'npm-one', source: { source: 'npm', package: 'x' } },
        ],
      }),
      'plugins/local-one/.claude-plugin/plugin.json': pluginManifestJson('local-one'),
    });
  }

  /** The `details` of the one audit row of [kind] about [pluginId]. */
  async function auditDetails(kind: string, pluginId: string): Promise<Record<string, unknown>> {
    const result = await harness.app
      .get<PersistenceContext>(PERSISTENCE_CONTEXT)
      .db.execute(
        `SELECT details FROM audit_events WHERE kind = '${kind}' AND subject_id = '${pluginId}'`,
      );
    expect(result.rows).toHaveLength(1);
    return result.rows[0]?.['details'] as Record<string, unknown>;
  }

  async function approvedDigest(pluginId: string): Promise<unknown> {
    const result = await harness.app
      .get<PersistenceContext>(PERSISTENCE_CONTEXT)
      .db.execute(`SELECT approved_digest FROM claude_plugins WHERE id = '${pluginId}'`);
    return result.rows[0]?.['approved_digest'];
  }

  /** What the staging area holds besides the installed plugins — a clone or checkout left behind. */
  function leftovers(): string[] {
    return readdirSync(pluginDownloadDir).filter((entry) => entry.startsWith('.'));
  }

  describe('GET .../marketplaces', () => {
    it('lists every declared marketplace, by name', async () => {
      const response = await get('/engines/claude/plugins/marketplaces');
      expect(response.status).toBe(200);
      expect(response.body.marketplaces).toEqual(
        expect.arrayContaining([{ name: 'acme' }, { name: 'ghost-source' }]),
      );
    });

    it('answers 401 without a bearer token', async () => {
      const response = await request(harness.app.getHttpServer()).get(
        '/engines/claude/plugins/marketplaces',
      );
      expect(response.status).toBe(401);
    });
  });

  describe('GET .../marketplaces/:name', () => {
    it('lists a declared marketplace’s own catalogue, marking the unsupported entry', async () => {
      const response = await get('/engines/claude/plugins/marketplaces/acme');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        name: 'acme',
        plugins: [
          {
            name: 'my-plugin',
            description: 'A fixture plugin',
            supported: true,
            sourceType: 'marketplace',
            repository: null,
            path: 'plugins/my-plugin',
            pin: null,
            unsupportedKind: null,
          },
          {
            name: 'unsupported',
            description: 'points at another repo',
            supported: false,
            sourceType: 'unsupported',
            repository: null,
            path: null,
            pin: null,
            unsupportedKind: 'unknown',
          },
        ],
      });
    });

    it('answers 403 for a marketplace the allowlist does not declare — S-201', async () => {
      const response = await get('/engines/claude/plugins/marketplaces/ghost');
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('PLUGIN_MARKETPLACE_NOT_ALLOWED');
    });

    it('answers 502 for a declared marketplace whose source cannot be reached — S-203', async () => {
      const response = await get('/engines/claude/plugins/marketplaces/ghost-source');
      expect(response.status).toBe(502);
      expect(response.body.error.code).toBe('PLUGIN_SOURCE_UNAVAILABLE');
    });
  });

  describe('POST /engines/claude/plugins/marketplace', () => {
    it('installs a plugin and composes-ready — 201, present in the list — S-200', async () => {
      const response = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'my-plugin',
      });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        origin: 'marketplace',
        marketplace: 'acme',
        name: 'my-plugin',
        state: 'current',
        enabled: true,
      });
      expect(typeof response.body.commit).toBe('string');
      expect(response.body.commit).toHaveLength(40);
      expect(existsSync(response.body.path)).toBe(true);

      const list = await get('/engines/claude/plugins');
      expect(list.body.plugins).toHaveLength(1);
      expect(list.body.plugins[0].id).toBe(response.body.id);
    });

    it('answers 403 installing from a marketplace the allowlist does not declare — S-201', async () => {
      const response = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'ghost',
        plugin: 'my-plugin',
      });
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('PLUGIN_MARKETPLACE_NOT_ALLOWED');
    });

    it('answers 502 installing from a declared marketplace whose source cannot be reached — S-203', async () => {
      const response = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'ghost-source',
        plugin: 'my-plugin',
      });
      expect(response.status).toBe(502);
      expect(response.body.error.code).toBe('PLUGIN_SOURCE_UNAVAILABLE');
      expect((await get('/engines/claude/plugins')).body.plugins).toEqual([]);
    });

    it('answers 404 for a plugin the marketplace does not list', async () => {
      const response = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'nope',
      });
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('PLUGIN_NOT_FOUND');
    });

    it('answers 422 for a plugin whose source is not a supported kind — S-204', async () => {
      const response = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'unsupported',
      });
      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe('PLUGIN_PATH_INVALID');
    });

    it('is idempotent — installing the same plugin twice answers the same row — S-207', async () => {
      const first = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'my-plugin',
      });
      const second = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'my-plugin',
      });

      expect(second.status).toBe(201);
      expect(second.body.id).toBe(first.body.id);
      expect((await get('/engines/claude/plugins')).body.plugins).toHaveLength(1);
    });

    it('two concurrent installs of the same plugin leave exactly one row and one directory — S-208', async () => {
      const [a, b] = await Promise.all([
        post('/engines/claude/plugins/marketplace', { marketplace: 'acme', plugin: 'my-plugin' }),
        post('/engines/claude/plugins/marketplace', { marketplace: 'acme', plugin: 'my-plugin' }),
      ]);

      expect(a.status).toBe(201);
      expect(b.status).toBe(201);
      expect(a.body.id).toBe(b.body.id);
      expect(a.body.path).toBe(b.body.path);

      const list = await get('/engines/claude/plugins');
      expect(list.body.plugins).toHaveLength(1);
    });

    it('answers 401 without a bearer token', async () => {
      const response = await request(harness.app.getHttpServer())
        .post('/engines/claude/plugins/marketplace')
        .send({ marketplace: 'acme', plugin: 'my-plugin' });
      expect(response.status).toBe(401);
    });
  });

  describe('update — GET and POST .../:id/update, plan 13, S-205', () => {
    it('answers no update available right after installing', async () => {
      const added = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'my-plugin',
      });

      const check = await get(`/engines/claude/plugins/${String(added.body.id)}/update`);

      expect(check.status).toBe(200);
      expect(check.body).toMatchObject({ available: false, diff: null });
    });

    it('answers an update is available, with the diff, after the marketplace moves — and applies it only on POST', async () => {
      const added = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'my-plugin',
      });
      const oldCommit = added.body.commit as string;
      expect(added.body.manifest.commands).toEqual(['deploy']);

      fixture.commit({
        'plugins/my-plugin/commands/rollback.md': '# rollback',
      });

      const check = await get(`/engines/claude/plugins/${String(added.body.id)}/update`);
      expect(check.status).toBe(200);
      expect(check.body.available).toBe(true);
      expect(check.body.newCommit).not.toBe(oldCommit);
      expect(check.body.diff.commandsAdded).toEqual(['rollback']);

      // A check alone never changes what is installed.
      const stillOld = await get('/engines/claude/plugins');
      expect(stillOld.body.plugins[0].commit).toBe(oldCommit);

      const applied = await post(`/engines/claude/plugins/${String(added.body.id)}/update`, {});
      expect(applied.status).toBe(200);
      expect(applied.body.commit).toBe(check.body.newCommit);
      expect(applied.body.manifest.commands).toEqual(['deploy', 'rollback']);
    });

    it("refuses applying somebody else's update", async () => {
      const added = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'my-plugin',
      });

      const response = await post(
        `/engines/claude/plugins/${String(added.body.id)}/update`,
        {},
        other,
      );
      expect(response.status).toBe(403);
    });
  });

  describe('removing a marketplace plugin — plan 13, S-209', () => {
    it('deletes the row and the directory it downloaded', async () => {
      const added = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'my-plugin',
      });
      expect(existsSync(added.body.path)).toBe(true);

      const removed = await del(`/engines/claude/plugins/${String(added.body.id)}`);
      expect(removed.status).toBe(204);
      expect(existsSync(added.body.path)).toBe(false);
    });
  });

  describe('cross-user isolation — plan 13, S-210', () => {
    it("never shows one user's marketplace plugin to another", async () => {
      const added = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'my-plugin',
      });

      expect((await get('/engines/claude/plugins', other)).body.plugins).toEqual([]);
      expect(
        (await post(`/engines/claude/plugins/${String(added.body.id)}/update`, {}, other)).status,
      ).toBe(403);
      expect((await del(`/engines/claude/plugins/${String(added.body.id)}`, other)).status).toBe(
        403,
      );
    });

    it('installs independently for two different users — different directories, both present', async () => {
      const mine = await post('/engines/claude/plugins/marketplace', {
        marketplace: 'acme',
        plugin: 'my-plugin',
      });
      const theirs = await post(
        '/engines/claude/plugins/marketplace',
        { marketplace: 'acme', plugin: 'my-plugin' },
        other,
      );

      expect(mine.body.id).not.toBe(theirs.body.id);
      expect(mine.body.path).not.toBe(theirs.body.path);
      expect(existsSync(mine.body.path)).toBe(true);
      expect(existsSync(theirs.body.path)).toBe(true);
    });
  });

  describe('entries from another repository — plan 29, B-03, B-04, B-05', () => {
    beforeEach(() => {
      publishOuter(firstSha);
    });

    const install = (plugin: string) => post(ROUTE, { marketplace: 'outer', plugin });

    it('lists each entry with where it comes from — S-11, S-12, S-26', async () => {
      const response = await get('/engines/claude/plugins/marketplaces/outer');
      expect(response.status).toBe(200);
      const byName = new Map(
        (response.body.plugins as { name: string }[]).map((entry) => [entry.name, entry]),
      );

      expect(byName.get('local-one')).toMatchObject({
        supported: true,
        sourceType: 'marketplace',
        path: 'plugins/local-one',
        repository: null,
      });
      expect(byName.get('ext-subdir')).toEqual({
        name: 'ext-subdir',
        description: null,
        supported: true,
        sourceType: 'git',
        repository: externalUrl,
        path: 'plugins/ext',
        pin: firstSha,
        unsupportedKind: null,
      });
      expect(byName.get('ext-root')).toMatchObject({
        sourceType: 'git',
        path: null,
        pin: firstSha,
      });
      expect(byName.get('ext-ref')).toMatchObject({ sourceType: 'git', pin: 'main' });
      expect(byName.get('ext-head')).toMatchObject({ sourceType: 'git', pin: null });
      expect(byName.get('ext-github')).toMatchObject({
        sourceType: 'git',
        repository: 'https://github.com/owner/name.git',
        pin: 'v1',
      });
      expect(byName.get('ext-http')).toMatchObject({
        supported: false,
        sourceType: 'unsupported',
        unsupportedKind: 'blockedUrl',
        repository: null,
      });
      expect(byName.get('npm-one')).toMatchObject({
        supported: false,
        sourceType: 'unsupported',
        unsupportedKind: 'npm',
      });
    });

    it('installs the root of the other repository, at the catalogue’s sha — S-13, S-27', async () => {
      const response = await install('ext-root');

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ origin: 'marketplace', name: 'ext-root-own-name' });
      expect(response.body.commit).toBe(outer.head());
      expect(path.basename(response.body.path as string)).toBe('ext-root');
      expect(existsSync(path.join(response.body.path as string, '.claude-plugin'))).toBe(true);
      expect(leftovers()).toEqual([]);
    });

    it('installs only the folder, as it was at the sha, and says whose code it is — S-14, S-17, S-24', async () => {
      const response = await install('ext-subdir');

      expect(response.status).toBe(201);
      expect(response.body.name).toBe('ext-folder');
      // The other repository moved on to `rollback`; the catalogue still fixes the first commit.
      expect(response.body.manifest.commands).toEqual(['deploy']);
      expect(existsSync(path.join(response.body.path as string, 'bare'))).toBe(false);

      const details = await auditDetails('engine.pluginAdded', response.body.id as string);
      expect(details).toMatchObject({
        messageKey: 'engines.claude.plugin.descriptionMarketplaceExternal',
        params: { repository: externalUrl, sourceCommit: firstSha.slice(0, 12) },
      });
    });

    it.each(['ext-ref', 'ext-head'])(
      'installs what %s resolves to now — S-15, S-16',
      async (plugin) => {
        const response = await install(plugin);

        expect(response.status).toBe(201);
        expect(response.body.manifest.commands).toEqual(['deploy', 'rollback']);
        const details = await auditDetails('engine.pluginAdded', response.body.id as string);
        expect(details['params']).toMatchObject({ sourceCommit: secondSha.slice(0, 12) });
      },
    );

    it.each([
      [
        'a folder that leaves the repository by a symlink — S-18',
        'ext-escape',
        422,
        'PLUGIN_PATH_INVALID',
      ],
      ['an address the configuration refuses — S-26', 'ext-http', 422, 'PLUGIN_PATH_INVALID'],
      ['a repository that cannot be reached — S-19', 'ext-gone', 502, 'PLUGIN_SOURCE_UNAVAILABLE'],
      [
        'a sha the repository does not have — S-20',
        'ext-lost-sha',
        502,
        'PLUGIN_SOURCE_UNAVAILABLE',
      ],
      ['a folder with no plugin manifest — S-21', 'ext-bare', 502, 'PLUGIN_SOURCE_UNAVAILABLE'],
    ])(
      'refuses %s, installing nothing and leaving nothing',
      async (_label, plugin, status, code) => {
        const response = await install(plugin);

        expect(response.status).toBe(status);
        expect(response.body.error.code).toBe(code);
        expect((await get('/engines/claude/plugins')).body.plugins).toEqual([]);
        expect(leftovers()).toEqual([]);
        expect(readdirSync(outside)).toEqual([]);
      },
    );

    it('updates when the catalogue moves the sha, swapping the content — S-35, S-36', async () => {
      const added = await install('ext-subdir');
      const id = added.body.id as string;
      const moved = publishOuter(secondSha);

      const check = await get(`/engines/claude/plugins/${id}/update`);
      expect(check.body).toMatchObject({ available: true, newCommit: moved });
      expect(check.body.diff.commandsAdded).toEqual(['rollback']);

      const applied = await post(`/engines/claude/plugins/${id}/update`, {});
      expect(applied.status).toBe(200);
      expect(applied.body.commit).toBe(moved);
      expect(applied.body.manifest.commands).toEqual(['deploy', 'rollback']);
      expect(existsSync(path.join(added.body.path as string, 'commands', 'rollback.md'))).toBe(
        true,
      );
      const details = await auditDetails('engine.pluginUpdated', id);
      expect(details).toMatchObject({
        messageKey: 'engines.claude.plugin.descriptionUpdateExternal',
        params: { repository: externalUrl, sourceCommit: secondSha.slice(0, 12) },
      });
    });

    it('two applies of the same update at once leave one whole plugin and nothing aside — S-38', async () => {
      const added = await install('ext-subdir');
      const id = added.body.id as string;
      const installedAt = added.body.path as string;
      publishOuter(secondSha);

      const results = await Promise.all([
        post(`/engines/claude/plugins/${id}/update`, {}),
        post(`/engines/claude/plugins/${id}/update`, {}),
      ]);

      expect(results.map((result) => result.status)).toContain(200);
      expect(readdirSync(path.dirname(installedAt))).toEqual(['ext-subdir']);
      expect(existsSync(path.join(installedAt, 'commands', 'rollback.md'))).toBe(true);
      expect(leftovers()).toEqual([]);
    });

    it('finds the entry by its catalogue name when the marketplace moves alone, same digest — S-34, S-37', async () => {
      const added = await install('ext-root');
      const id = added.body.id as string;
      const digest = await approvedDigest(id);
      const moved = publishOuter(firstSha);

      const check = await get(`/engines/claude/plugins/${id}/update`);
      expect(check.body).toMatchObject({ available: true, newCommit: moved });
      expect(check.body.diff).toMatchObject({ commandsAdded: [], commandsRemoved: [] });

      const applied = await post(`/engines/claude/plugins/${id}/update`, {});
      expect(applied.status).toBe(200);
      expect(applied.body.commit).toBe(moved);
      expect(await approvedDigest(id)).toBe(digest);
    });
  });
});
