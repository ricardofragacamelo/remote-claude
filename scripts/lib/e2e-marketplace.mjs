/**
 * The marketplace of an e2e run (plan 29, B-10) — two local git repositories, never the network:
 *
 * - the **marketplace**, declared in the run's allowlist, whose catalogue lists one plugin in a
 *   folder of its own, one in the second repository (`git-subdir`, fixed at its commit) and one npm
 *   package, which is listed but never installable;
 * - the **external** repository, where that second plugin lives.
 *
 * The backend of the run fetches the external one over `file://`, which only this stack allows
 * (`RC_PLUGIN_SOURCE_SCHEMES=https,file` in {@link import('./stack.mjs').ephemeralEnvironment}).
 * The same "a real local repository, the suite owning every commit" the integration tests of the
 * plan 13 use (`backend/test/support/fixtures/git-marketplace-fixture.ts`).
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** The name the run's allowlist declares the marketplace under. */
export const E2E_MARKETPLACE_NAME = 'e2e-market';

/** The plugins of the catalogue, by what each proves. */
export const E2E_MARKETPLACE_PLUGINS = {
  local: 'e2e-local-pack',
  external: 'e2e-external-pack',
  npm: 'e2e-npm-pack',
};

/** The folder of the external plugin inside its repository. */
export const E2E_EXTERNAL_PLUGIN_PATH = 'plugins/external-pack';

/**
 * Where a run's repositories live — keyed by the backend's port, like the plugin folders of
 * {@link import('./stack.mjs').ephemeralEnvironment}, so two runs never share one.
 *
 * @param {{ backend: number }} ports
 * @returns {{ root: string, marketplace: string, external: string }}
 */
export function e2eMarketplacePaths(ports) {
  const root = path.join(os.tmpdir(), `remote-claude-e2e-marketplace-${String(ports.backend)}`);
  return {
    root,
    marketplace: path.join(root, 'marketplace'),
    external: path.join(root, 'external'),
  };
}

/**
 * Runs `git` in [cwd], with an identity of its own — the machine's is not the suite's.
 *
 * @param {string} cwd
 * @param {...string} args
 * @returns {string}
 */
function git(cwd, ...args) {
  return execFileSync(
    'git',
    ['-c', 'user.email=e2e@example.invalid', '-c', 'user.name=e2e', ...args],
    { cwd, encoding: 'utf8' },
  ).trim();
}

/**
 * Writes [files] under [dir], commits them as the first commit, and answers that commit.
 *
 * @param {string} dir
 * @param {Record<string, string>} files path within the repository → content
 * @returns {string}
 */
function repositoryOf(dir, files) {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, 'init', '--quiet', '--initial-branch=main');
  for (const [relative, content] of Object.entries(files)) {
    const file = path.join(dir, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '--quiet', '-m', 'e2e');
  return git(dir, 'rev-parse', 'HEAD');
}

/**
 * A plugin's own manifest and one command, so the install has something to show.
 *
 * @param {string} folder
 * @param {string} name
 * @returns {Record<string, string>}
 */
function pluginFiles(folder, name) {
  return {
    [`${folder}/.claude-plugin/plugin.json`]: JSON.stringify({ name }),
    [`${folder}/commands/hello.md`]: `# hello from ${name}\n`,
  };
}

/**
 * Creates the run's two repositories, replacing whatever a previous run on the same port left.
 *
 * @param {{ backend: number }} ports
 * @returns {{ name: string, url: string, externalUrl: string, externalSha: string }} what the
 *   allowlist declares, and what the suite expects the install dialog to say
 */
export function writeE2eMarketplace(ports) {
  const paths = e2eMarketplacePaths(ports);
  fs.rmSync(paths.root, { recursive: true, force: true });

  const externalSha = repositoryOf(
    paths.external,
    pluginFiles(E2E_EXTERNAL_PLUGIN_PATH, E2E_MARKETPLACE_PLUGINS.external),
  );
  const externalUrl = `file://${paths.external}`;
  const catalogue = {
    name: E2E_MARKETPLACE_NAME,
    plugins: [
      {
        name: E2E_MARKETPLACE_PLUGINS.local,
        description: 'A plugin in a folder of the marketplace.',
        source: './plugins/local-pack',
      },
      {
        name: E2E_MARKETPLACE_PLUGINS.external,
        description: 'A plugin in another repository.',
        source: {
          source: 'git-subdir',
          url: externalUrl,
          path: E2E_EXTERNAL_PLUGIN_PATH,
          sha: externalSha,
        },
      },
      {
        name: E2E_MARKETPLACE_PLUGINS.npm,
        description: 'A package this product does not install.',
        source: { source: 'npm', package: 'e2e-npm-pack' },
      },
    ],
  };
  repositoryOf(paths.marketplace, {
    '.claude-plugin/marketplace.json': JSON.stringify(catalogue),
    ...pluginFiles('plugins/local-pack', E2E_MARKETPLACE_PLUGINS.local),
  });

  return { name: E2E_MARKETPLACE_NAME, url: paths.marketplace, externalUrl, externalSha };
}

/**
 * The `marketplaces:` section of a run's allowlist.
 *
 * @param {readonly { name: string, url: string }[]} marketplaces
 * @returns {string}
 */
export function marketplacesSection(marketplaces) {
  if (marketplaces.length === 0) {
    return '';
  }
  const entries = marketplaces
    .map(
      (marketplace) =>
        `  - name: ${marketplace.name}\n    source:\n      type: git\n      url: ${marketplace.url}`,
    )
    .join('\n');
  return `\n# Generated for one e2e run (plan 29, B-10) — local repositories, never the network.\nmarketplaces:\n${entries}\n`;
}

/**
 * Removes a run's repositories.
 *
 * @param {{ backend: number }} ports
 */
export function removeE2eMarketplace(ports) {
  fs.rmSync(e2eMarketplacePaths(ports).root, { recursive: true, force: true });
}
