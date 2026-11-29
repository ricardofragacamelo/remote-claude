import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { workspaceAllowlistSchema } from '../../../packages/config/src/workspace-allowlist.ts';
import {
  E2E_EXTERNAL_PLUGIN_PATH,
  E2E_MARKETPLACE_NAME,
  E2E_MARKETPLACE_PLUGINS,
  e2eMarketplacePaths,
  marketplacesSection,
  removeE2eMarketplace,
  writeE2eMarketplace,
} from '../../../scripts/lib/e2e-marketplace.mjs';

/** A port no real run uses, so the test never touches a run's repositories. */
const ports = { backend: 1 };

/** @param {string} dir */
function headOf(dir) {
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
}

afterEach(() => {
  removeE2eMarketplace(ports);
});

describe('the marketplace of an e2e run — plan 29, B-10', () => {
  it('writes the external repository first, and a catalogue that fixes it at its commit', () => {
    const written = writeE2eMarketplace(ports);
    const paths = e2eMarketplacePaths(ports);
    const catalogue = JSON.parse(
      fs.readFileSync(path.join(paths.marketplace, '.claude-plugin', 'marketplace.json'), 'utf8'),
    );

    expect(written).toEqual({
      name: E2E_MARKETPLACE_NAME,
      url: paths.marketplace,
      externalUrl: `file://${paths.external}`,
      externalSha: headOf(paths.external),
    });
    expect(catalogue.plugins.map((/** @type {{ name: string }} */ plugin) => plugin.name)).toEqual([
      E2E_MARKETPLACE_PLUGINS.local,
      E2E_MARKETPLACE_PLUGINS.external,
      E2E_MARKETPLACE_PLUGINS.npm,
    ]);
    expect(catalogue.plugins[1].source).toEqual({
      source: 'git-subdir',
      url: written.externalUrl,
      path: E2E_EXTERNAL_PLUGIN_PATH,
      sha: written.externalSha,
    });
  });

  it('commits each plugin with its own manifest, where the catalogue says', () => {
    writeE2eMarketplace(ports);
    const paths = e2eMarketplacePaths(ports);

    /** @type {[string, string, string][]} */
    const plugins = [
      [paths.marketplace, 'plugins/local-pack', E2E_MARKETPLACE_PLUGINS.local],
      [paths.external, E2E_EXTERNAL_PLUGIN_PATH, E2E_MARKETPLACE_PLUGINS.external],
    ];
    for (const [dir, folder, name] of plugins) {
      const manifest = path.join(dir, folder, '.claude-plugin', 'plugin.json');
      expect(JSON.parse(fs.readFileSync(manifest, 'utf8'))).toEqual({ name });
    }
  });

  it('replaces what a previous run on the same port left', () => {
    const first = writeE2eMarketplace(ports);
    const second = writeE2eMarketplace(ports);

    expect(second.url).toBe(first.url);
    expect(headOf(e2eMarketplacePaths(ports).external)).toBe(second.externalSha);
  });

  it('removes both repositories', () => {
    writeE2eMarketplace(ports);
    removeE2eMarketplace(ports);

    expect(fs.existsSync(e2eMarketplacePaths(ports).root)).toBe(false);
  });

  it('keys the repositories by the backend port', () => {
    expect(e2eMarketplacePaths({ backend: 2 }).root).not.toBe(e2eMarketplacePaths(ports).root);
  });
});

describe('the marketplaces section of a run allowlist — plan 29, B-10', () => {
  it('is nothing without a marketplace', () => {
    expect(marketplacesSection([])).toBe('');
  });

  it('is what the allowlist schema reads as declared marketplaces', () => {
    const text = `roots:\n  - path: /tmp\n    label: Scratch\n    users:\n      - someone\n${marketplacesSection(
      [
        { name: 'one', url: '/tmp/one' },
        { name: 'two', url: 'https://example.invalid/two.git' },
      ],
    )}`;
    const parsed = workspaceAllowlistSchema.safeParse(parseYaml(text));

    expect(parsed.success).toBe(true);
    expect(parsed.data?.marketplaces).toEqual([
      { name: 'one', source: { type: 'git', url: '/tmp/one' } },
      { name: 'two', source: { type: 'git', url: 'https://example.invalid/two.git' } },
    ]);
  });
});
