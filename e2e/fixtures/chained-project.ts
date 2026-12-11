import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { expect } from '@playwright/test';

import { callApi } from './api';
import type { AuthenticatedUser } from './auth';

/**
 * The project the chained work of plan 34 runs on (B-37): a git repository with the files of
 * `chained-project/` — a verification that answers in well under a second, `node check.mjs` or
 * `npm test`, and a spec. The app's suite sends the same files through the API (B-39).
 */
const SOURCE = path.join(import.meta.dirname, 'chained-project');

/** The files of the project, before its first commit. */
function filesOf(answer: string): Readonly<Record<string, string>> {
  const files = Object.fromEntries(
    fs.readdirSync(SOURCE).map((name) => [name, fs.readFileSync(path.join(SOURCE, name), 'utf8')]),
  );
  return { ...files, 'answer.txt': `${answer}\n`, '.gitignore': '.attempts\n' };
}

/** Runs `git` in [folder]. */
export function git(folder: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: folder, encoding: 'utf8' }).trim();
}

/** A fresh project at [folder] — `answer.txt` holding [answer] —, committed on `main` by a named person. */
export function chainedProject(folder: string, answer = '41'): string {
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(filesOf(answer))) {
    fs.writeFileSync(path.join(folder, name), text);
  }
  git(folder, 'init', '-q', '-b', 'main');
  git(folder, 'config', 'user.name', 'Pessoa');
  git(folder, 'config', 'user.email', 'pessoa@example.test');
  git(folder, 'add', '.');
  git(folder, 'commit', '-q', '-m', 'start');
  return folder;
}

/**
 * Allows [pattern] in [folder], as a person does on the rules screen — a broad reach acknowledged, as
 * the screen asks before it grants one; the rule, by its id.
 */
export async function allowIn(
  user: AuthenticatedUser,
  folder: string,
  pattern: string,
): Promise<string> {
  const response = await callApi(user, '/permission-rules', {
    method: 'POST',
    body: {
      pattern,
      decision: 'allow',
      scope: 'project',
      projectPath: folder,
      acknowledgeBroad: true,
    },
  });
  const text = await response.text();
  expect(response.status, text).toBe(201);
  return String((JSON.parse(text) as { id?: string; rule?: { id: string } }).id ?? '');
}

/** The subjects of the commits on the branch checked out in [folder], newest first. */
export function commitsOf(folder: string): string[] {
  return git(folder, 'log', '--format=%s').split('\n');
}
