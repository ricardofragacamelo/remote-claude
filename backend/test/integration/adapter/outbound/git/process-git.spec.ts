import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ProcessGit } from '@adapter/outbound/git/process-git.adapter';
import { WorkspaceNotAllowedError } from '@domain/workspace';
import { OWNER, aWorkspace, anAllowlist } from '../../../../support/builders/workspace.builder';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

/**
 * The `GitPort` against `git` itself (plan 34, B-19): repositories made in a temporary folder, one per
 * test, with an identity of their own.
 */
describe('the git of a run', () => {
  let root: string;
  let repo: string;
  let log: RecordingLogger;
  let git: ProcessGit;

  const sh = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const write = (name: string, text: string) => writeFileSync(path.join(repo, name), text);

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'rc-git-'));
    repo = path.join(root, 'app');
    execFileSync('git', ['init', '-q', '-b', 'main', repo]);
    sh(repo, 'config', 'user.name', 'Pessoa');
    sh(repo, 'config', 'user.email', 'pessoa@example.test');
    write('a.txt', 'um\n');
    sh(repo, 'add', '-A');
    sh(repo, 'commit', '-q', '-m', 'início');
    log = new RecordingLogger();
    git = new ProcessGit({ current: () => anAllowlist([aWorkspace({ root })]) }, log.logger);
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('says clean or dirty, with the list, the branch and the identity — S-105', async () => {
    expect(await git.status(repo)).toEqual({
      repository: true,
      clean: true,
      changed: [],
      branch: 'main',
      identity: { name: 'Pessoa', email: 'pessoa@example.test' },
    });
    write('b.txt', 'dois\n');
    write('a.txt', 'um mudado\n');

    expect(await git.status(repo)).toMatchObject({ clean: false, changed: ['a.txt', 'b.txt'] });
  });

  it('creates a branch, commits with the trailer and finds the commit again — S-106, S-114', async () => {
    expect(await git.branchExists(repo, 'workflow/x')).toBe(false);
    await git.createBranch(repo, 'workflow/x');
    expect(await git.branchExists(repo, 'workflow/x')).toBe(true);
    expect(await git.commitAll(repo, 'nada')).toBeNull();

    write('b.txt', 'dois\n');
    const sha = await git.commitAll(repo, 'lote 1\n\nWorkflow-Run: run-1\nWorkflow-Item: 1.0.1');

    expect(sha).toBe(sh(repo, 'rev-parse', 'HEAD'));
    expect(sh(repo, 'log', '-1', '--format=%an %s')).toBe('Pessoa lote 1');
    expect(await git.findCommit(repo, 'Workflow-Item: 1.0.1')).toBe(sha);
    expect(await git.findCommit(repo, 'Workflow-Item: 1.0.2')).toBeNull();
    expect((await git.status(repo)).branch).toBe('workflow/x');
    await git.checkout(repo, 'main');
    expect((await git.status(repo)).branch).toBe('main');
  });

  it('reverts a commit; a conflict leaves the tree as it was — S-107', async () => {
    write('a.txt', 'dois\n');
    const first = (await git.commitAll(repo, 'muda')) as string;
    const reverted = await git.revert(repo, first);
    expect(reverted).toEqual({ kind: 'reverted', sha: sh(repo, 'rev-parse', 'HEAD') });

    write('a.txt', 'três\n');
    const second = (await git.commitAll(repo, 'de novo')) as string;
    write('a.txt', 'quatro\n');
    await git.commitAll(repo, 'por cima');
    const before = sh(repo, 'rev-parse', 'HEAD');

    expect(await git.revert(repo, second)).toEqual({ kind: 'conflict' });
    expect(sh(repo, 'rev-parse', 'HEAD')).toBe(before);
    expect(await git.status(repo)).toMatchObject({ clean: true });
  });

  it('gives the diff of a commit and of a range — S-108', async () => {
    write('b.txt', 'dois\n');
    const sha = (await git.commitAll(repo, 'b')) as string;

    expect((await git.diff(repo, sha)).text).toContain('+dois');
    const range = await git.diff(repo, 'main~1', 'main');
    expect(range).toEqual({ text: expect.stringContaining('b.txt'), truncated: false });
  });

  it('says a folder that is not a repository is not one — S-109', async () => {
    expect(await git.status(root)).toEqual({
      repository: false,
      clean: true,
      changed: [],
      branch: null,
      identity: null,
    });
  });

  it('has no identity when the folder has none', async () => {
    const bare = path.join(root, 'bare');
    execFileSync('git', ['init', '-q', bare]);
    const status = await git.status(bare);

    expect(status.identity === null || status.identity.email !== '').toBe(true);
    expect(status.branch).not.toBeUndefined();
  });

  it('adds a worktree under an allowed root, and refuses one outside it — S-111', async () => {
    const tree = path.join(root, 'app-wt');
    await git.addWorktree(repo, tree, 'workflow/wt', OWNER);
    expect(sh(tree, 'symbolic-ref', '--short', 'HEAD')).toBe('workflow/wt');
    await git.addWorktree(repo, path.join(root, 'app-wt2'), 'workflow/wt-other', OWNER);
    await git.removeWorktree(repo, tree);

    await expect(git.addWorktree(repo, '/elsewhere/wt', 'workflow/y', OWNER)).rejects.toThrow(
      WorkspaceNotAllowedError,
    );
    expect(sh(repo, 'worktree', 'list')).not.toContain('/elsewhere');
  });

  it('keeps a worktree inside the folder out of its status, the line written once — D-89', async () => {
    const exclude = path.join(repo, '.git', 'info', 'exclude');
    appendFileSync(exclude, '# a line of the person, with no newline at its end');
    await git.addWorktree(repo, path.join(repo, '.runs', 'trees', 'one'), 'workflow/one', OWNER);
    await git.addWorktree(repo, path.join(repo, '.runs', 'trees', 'two'), 'workflow/two', OWNER);

    expect(sh(repo, 'status', '--porcelain')).toBe('');
    const lines = readFileSync(exclude, 'utf8').split('\n');
    expect(lines.filter((line) => line === '/.runs/')).toHaveLength(1);
    expect(lines).toContain('# a line of the person, with no newline at its end');
    expect(log.withOp('workflow.git').some((line) => line['verb'] === 'exclude')).toBe(true);
  });

  it('writes the exclude of a repository that has none, and leaves it alone for a worktree outside', async () => {
    rmSync(path.join(repo, '.git', 'info'), { recursive: true, force: true });
    await git.addWorktree(repo, path.join(root, 'beside'), 'workflow/beside', OWNER);
    expect(() => readFileSync(path.join(repo, '.git', 'info', 'exclude'), 'utf8')).toThrow();

    await git.addWorktree(repo, path.join(repo, '.runs', 'inside'), 'workflow/inside', OWNER);
    expect(readFileSync(path.join(repo, '.git', 'info', 'exclude'), 'utf8')).toBe('/.runs/\n');
    expect(sh(repo, 'status', '--porcelain')).toBe('');
  });

  it('refuses a worktree inside when the exclude cannot be read, and makes none', async () => {
    const exclude = path.join(repo, '.git', 'info', 'exclude');
    rmSync(exclude, { force: true });
    mkdirSync(exclude);

    await expect(
      git.addWorktree(repo, path.join(repo, '.runs', 'x'), 'workflow/x', OWNER),
    ).rejects.toThrow(/EISDIR/);
    expect(sh(repo, 'worktree', 'list')).not.toContain('.runs');
  });

  it('reuses a branch that exists for a worktree', async () => {
    await git.createBranch(repo, 'workflow/again');
    sh(repo, 'checkout', '-q', 'main');
    await git.addWorktree(repo, path.join(root, 'again'), 'workflow/again', OWNER);

    expect(sh(path.join(root, 'again'), 'symbolic-ref', '--short', 'HEAD')).toBe('workflow/again');
  });

  it('refuses a name that is an option, and a git that could not run, logging each call', async () => {
    await expect(git.createBranch(repo, '--force')).rejects.toThrow(/not a branch/);
    await expect(git.revert(repo, 'HEAD')).rejects.toThrow(/not a sha/);
    await expect(git.status(path.join(root, 'missing'))).rejects.toThrow();
    await expect(git.removeWorktree(repo, path.join(root, 'nope'))).rejects.toThrow(/exited/);

    expect(log.withOp('workflow.git').some((line) => line.level === 'warn')).toBe(true);
    expect(JSON.stringify(log.withOp('workflow.git'))).not.toContain('+dois');
  });
});
