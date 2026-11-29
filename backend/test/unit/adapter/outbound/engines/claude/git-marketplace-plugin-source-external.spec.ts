import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GitMarketplacePluginSource } from '@adapter/outbound/engines/claude/git-marketplace-plugin-source';
import type { GitCommand } from '@adapter/outbound/engines/claude/git-marketplace-plugin-source';
import { ClaudePluginManifestReader } from '@adapter/outbound/engines/claude/plugin-manifest.reader';
import type { PreparedMarketplacePlugin } from '@application/engines/claude';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';

const MARKETPLACE_COMMIT = 'a'.repeat(40);
const EXTERNAL_SHA = '0123456789abcdef0123456789abcdef01234567';
const EXTERNAL_URL = 'https://plugins.example.com/team/ext.git';
const SOURCE = { type: 'git' as const, url: 'https://example.invalid/acme.git' };

/** The catalogue every clone of this fixture's marketplace holds — one entry per shape. */
const CATALOGUE = {
  name: 'acme',
  plugins: [
    { name: 'ext-root', source: { source: 'url', url: EXTERNAL_URL, sha: EXTERNAL_SHA } },
    {
      name: 'ext-subdir',
      source: { source: 'git-subdir', url: EXTERNAL_URL, path: 'plugins/ext', sha: EXTERNAL_SHA },
    },
    { name: 'ext-escape', source: { source: 'git-subdir', url: EXTERNAL_URL, path: 'link-out' } },
    { name: 'ext-absolute', source: { source: 'git-subdir', url: EXTERNAL_URL, path: '/etc' } },
    { name: 'ext-bare', source: { source: 'git-subdir', url: EXTERNAL_URL, path: 'bare' } },
    { name: 'ext-file', source: { source: 'url', url: 'file:///srv/ext' } },
    { name: 'ext-dash', source: { source: 'url', url: '--upload-pack=touch /tmp/pwned' } },
    { name: 'ext-npm', source: { source: 'npm', package: 'x' } },
  ],
};

interface GitCall {
  readonly args: readonly string[];
  readonly cwd: string | undefined;
}

function writePlugin(dir: string, name: string): void {
  mkdirSync(path.join(dir, '.claude-plugin'), { recursive: true });
  writeFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name }), 'utf8');
}

function isExternal(cwd: string | undefined): boolean {
  return cwd !== undefined && path.basename(cwd).startsWith('.external-');
}

/**
 * A `GitCommand` that runs nothing: `clone` writes [CATALOGUE]; in an `.external-*` directory,
 * `checkout` writes the other repository's tree — a plugin at the root and one in `plugins/ext`, a
 * symlink to [outside], and a folder with no manifest — and `rev-parse` answers [EXTERNAL_SHA].
 */
function fakeGit(
  outside: string,
  failExternalFetch = false,
): {
  readonly git: GitCommand;
  readonly calls: GitCall[];
} {
  const calls: GitCall[] = [];
  const git: GitCommand = async (args, { cwd }) => {
    calls.push({ args, cwd });
    const [subcommand] = args;
    if (subcommand === 'clone') {
      const destination = args.at(-1) as string;
      mkdirSync(path.join(destination, '.claude-plugin'), { recursive: true });
      writeFileSync(
        path.join(destination, '.claude-plugin', 'marketplace.json'),
        JSON.stringify(CATALOGUE),
        'utf8',
      );
      return '';
    }
    if (subcommand === 'init') {
      // A real `git init`: the fetch's own repository, which is never the plugin's.
      mkdirSync(path.join(cwd as string, '.git', 'objects'), { recursive: true });
      return '';
    }
    if (subcommand === 'fetch' && failExternalFetch) {
      throw Object.assign(new Error(`could not read from ${EXTERNAL_URL}`), { code: 128 });
    }
    if (subcommand === 'checkout') {
      const tree = cwd as string;
      writePlugin(tree, 'from-the-root');
      writePlugin(path.join(tree, 'plugins', 'ext'), 'from-a-folder');
      symlinkSync(outside, path.join(tree, 'link-out'));
      mkdirSync(path.join(tree, 'bare'));
      return '';
    }
    if (subcommand === 'rev-parse') {
      return `${isExternal(cwd) ? EXTERNAL_SHA : MARKETPLACE_COMMIT}\n`;
    }
    return '';
  };
  return { git, calls };
}

describe('GitMarketplacePluginSource — an entry from another repository, plan 29, B-04, B-05', () => {
  let baseDir: string;
  let outside: string;
  let logger: RecordingLogger;

  beforeEach(() => {
    baseDir = mkdtempSync(path.join(tmpdir(), 'rc-marketplace-external-'));
    outside = mkdtempSync(path.join(tmpdir(), 'rc-marketplace-outside-'));
    writePlugin(outside, 'not-in-the-repository');
    logger = new RecordingLogger();
  });

  afterEach(() => {
    rmSync(baseDir, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  function sourceOf(git: GitCommand, externalSchemes = ['https']): GitMarketplacePluginSource {
    return new GitMarketplacePluginSource(
      { baseDir, externalSchemes },
      new ClaudePluginManifestReader(),
      logger.logger,
      git,
    );
  }

  function prepared(result: unknown): PreparedMarketplacePlugin {
    if (typeof result !== 'object' || result === null || 'kind' in result) {
      throw new Error(`expected a prepared plugin, got ${JSON.stringify(result)}`);
    }
    return result as PreparedMarketplacePlugin;
  }

  async function leftovers(): Promise<string[]> {
    const entries = await fs.readdir(baseDir);
    return entries.filter((entry) => !entry.startsWith('.plugin-'));
  }

  it('stages the root of the other repository, with its origin and the marketplace commit — S-13', async () => {
    const { git } = fakeGit(outside);

    const result = prepared(await sourceOf(git).prepare(SOURCE, 'ext-root'));

    expect(result.manifest.name).toBe('from-the-root');
    expect(result.commit).toBe(MARKETPLACE_COMMIT);
    expect(result.origin).toEqual({ repository: EXTERNAL_URL, commit: EXTERNAL_SHA });
    // The fetch's own `.git` stays behind with the checkout: it is not the plugin's.
    await expect(fs.stat(path.join(result.stagedAt, '.git'))).rejects.toThrow();
    expect(await leftovers()).toEqual([]);
  });

  it('stages only the folder of a git-subdir entry, fetched in an .external- directory — S-14', async () => {
    const { git, calls } = fakeGit(outside);

    const result = prepared(await sourceOf(git).prepare(SOURCE, 'ext-subdir'));

    expect(result.manifest.name).toBe('from-a-folder');
    const external = calls.filter((call) => isExternal(call.cwd)).map((call) => call.args[0]);
    expect(external).toEqual(['init', 'fetch', 'checkout', 'rev-parse']);
    expect(await leftovers()).toEqual([]);
  });

  it('refuses a folder that leaves the checkout by a symlink, and leaves nothing — S-18, S-23', async () => {
    const { git } = fakeGit(outside);

    const result = await sourceOf(git).prepare(SOURCE, 'ext-escape');

    expect(result).toMatchObject({ kind: 'pathInvalid' });
    expect(await fs.readdir(baseDir)).toEqual([]);
    expect(await fs.readdir(outside)).toEqual(['.claude-plugin']);
  });

  it('refuses an absolute folder — S-10', async () => {
    const { git } = fakeGit(outside);

    const result = await sourceOf(git).prepare(SOURCE, 'ext-absolute');

    expect(result).toMatchObject({ kind: 'pathInvalid' });
    expect(await fs.readdir(baseDir)).toEqual([]);
  });

  it('answers unavailable for a folder with no plugin manifest — S-21', async () => {
    const { git } = fakeGit(outside);

    expect(await sourceOf(git).prepare(SOURCE, 'ext-bare')).toEqual({ kind: 'unavailable' });
    expect(await fs.readdir(baseDir)).toEqual([]);
  });

  it('answers unavailable, and leaves nothing, when the other repository cannot be fetched — S-19, S-23', async () => {
    const { git } = fakeGit(outside, true);

    expect(await sourceOf(git).prepare(SOURCE, 'ext-root')).toEqual({ kind: 'unavailable' });

    expect(await fs.readdir(baseDir)).toEqual([]);
    expect(logger.withOp('engine.marketplace.external.fetch')).toEqual([
      expect.objectContaining({ exitCode: 128, timedOut: false }),
    ]);
    expect(JSON.stringify(logger.lines)).not.toContain('plugins.example.com');
  });

  it.each(['ext-file', 'ext-dash'])(
    'refuses %s before any git of its own — S-26, S-29',
    async (name) => {
      const { git, calls } = fakeGit(outside);

      const result = await sourceOf(git).prepare(SOURCE, name);

      expect(result).toMatchObject({ kind: 'pathInvalid' });
      expect(calls.map((call) => call.args[0])).toEqual(['clone', 'rev-parse']);
      expect(await fs.readdir(baseDir)).toEqual([]);
    },
  );

  it('fetches a file address once the configuration allows it — S-27', async () => {
    const { git, calls } = fakeGit(outside);

    const result = await sourceOf(git, ['https', 'file']).prepare(SOURCE, 'ext-file');

    expect(result).toMatchObject({ origin: { repository: 'file:///srv/ext' } });
    expect(calls.some((call) => call.args.includes('file:///srv/ext'))).toBe(true);
  });

  it('refuses a kind it does not install', async () => {
    const { git } = fakeGit(outside);

    expect(await sourceOf(git).prepare(SOURCE, 'ext-npm')).toMatchObject({ kind: 'pathInvalid' });
  });

  it('lists each entry with its origin, a refused address as blockedUrl — S-11, S-26', async () => {
    const { git } = fakeGit(outside);

    const listed = await sourceOf(git).listPlugins(SOURCE);
    const byName = new Map(
      (Array.isArray(listed) ? listed : []).map((entry) => [entry.name, entry]),
    );

    expect(byName.get('ext-subdir')).toMatchObject({
      supported: true,
      origin: {
        sourceType: 'git',
        repository: EXTERNAL_URL,
        path: 'plugins/ext',
        pin: EXTERNAL_SHA,
      },
    });
    expect(byName.get('ext-file')).toMatchObject({
      supported: false,
      origin: { sourceType: 'unsupported', unsupportedKind: 'blockedUrl' },
    });
    expect(byName.get('ext-npm')).toMatchObject({
      supported: false,
      origin: { sourceType: 'unsupported', unsupportedKind: 'npm' },
    });
  });
});
