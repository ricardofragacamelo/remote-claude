import { describe, expect, it } from 'vitest';

import { MAX_CHANGES } from '@application/workflow';
import { WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { triggered, triggerHarness } from '../../../support/workflow/trigger-harness';

const FOLDER = '/srv/projects/app';
const files = (extra = '') =>
  triggered(
    `trigger: { on: files.changed, workspace: ${FOLDER}${extra} }`,
    'limits: { concurrency: queue }',
  );

describe('the trigger files.changed — plan 32, B-48', () => {
  it('gathers a burst into one run after the debounce, with the paths and what happened — S-245', async () => {
    const harness = triggerHarness();
    await harness.active(files());
    harness.watcher.change(
      FOLDER,
      { path: 'src/a.ts', change: 'created' },
      { path: 'src/b.ts', change: 'modified' },
    );
    harness.watcher.change(
      FOLDER,
      { path: 'src/a.ts', change: 'modified' },
      { path: 'old.ts', change: 'deleted' },
    );
    expect(harness.runs.runs.size).toBe(0);

    harness.scheduler.advance(5_000);
    await Promise.resolve();
    await new Promise((resolve) => setImmediate(resolve));

    const [run] = [...harness.runs.runs.values()];
    expect(harness.runs.runs.size).toBe(1);
    expect(run?.trigger).toMatchObject({
      on: 'files.changed',
      data: {
        workspace: FOLDER,
        changes: [
          { path: 'src/a.ts', change: 'modified' },
          { path: 'src/b.ts', change: 'modified' },
          { path: 'old.ts', change: 'deleted' },
        ],
        truncated: false,
      },
    });
  });

  it('keeps the first thousand paths of a flood, and only the ones its globs take — S-246', async () => {
    const harness = triggerHarness();
    await harness.active(files(', paths: ["src/**"], debounce: 2s'));
    harness.watcher.change(FOLDER, { path: 'docs/x.md', change: 'created' });
    expect(harness.runs.runs.size).toBe(0);
    harness.scheduler.advance(10_000);

    harness.watcher.change(
      FOLDER,
      ...Array.from({ length: MAX_CHANGES + 5 }, (_, index) => ({
        path: `src/f${String(index)}.ts`,
        change: 'created' as const,
      })),
    );
    harness.scheduler.advance(2_000);
    await new Promise((resolve) => setImmediate(resolve));

    const data = [...harness.runs.runs.values()][0]?.trigger['data'] as {
      changes: unknown[];
      truncated: boolean;
    };
    expect(data.changes).toHaveLength(MAX_CHANGES);
    expect(data.truncated).toBe(true);
  });

  it('tells the owner of a folder that went away, and watches it again — S-247', async () => {
    const harness = triggerHarness();
    const id = await harness.active(files());
    harness.watcher.lose(FOLDER);

    expect(harness.lost).toEqual([{ userId: WORKFLOW_OWNER, workflowId: id, folder: FOLDER }]);
    expect(harness.watcher.open.has(FOLDER)).toBe(false);
    expect(harness.folders.rearm()).toBe(1);
    expect(harness.watcher.open.has(FOLDER)).toBe(true);
    expect(harness.folders.rearm()).toBe(0);
  });

  it('refuses one folder past the ceiling, and watches nothing for it — S-248', async () => {
    const harness = triggerHarness({ maxWatchers: 1 });
    await harness.active(files());
    const second = await harness.definitions.create(
      WORKFLOW_OWNER,
      triggered('trigger: { on: files.changed, workspace: /srv/other }'),
    );

    await expect(
      harness.definitions.activate(second.id, WORKFLOW_OWNER, 1, second.latest.contentHash),
    ).rejects.toMatchObject({
      code: 'WORKFLOW_WATCH_LIMIT',
      params: { max: 1 },
    });
    expect(harness.watcher.open.has('/srv/other')).toBe(false);
    expect(harness.folders.count).toBe(1);
  });

  it('starts, stops and changes the watch with the workflow, and at boot — S-249', async () => {
    const harness = triggerHarness();
    const id = await harness.active(files());
    expect(harness.watcher.open.has(FOLDER)).toBe(true);

    await harness.definitions.deactivate(id, WORKFLOW_OWNER);
    expect(harness.watcher.open.has(FOLDER)).toBe(false);

    await harness.definitions.activate(
      id,
      WORKFLOW_OWNER,
      1,
      (await harness.definitions.read(id, WORKFLOW_OWNER)).latest.contentHash,
    );
    const saved = await harness.definitions.save(
      id,
      WORKFLOW_OWNER,
      files().replace(FOLDER, '/srv/next'),
      1,
    );
    await harness.definitions.activate(id, WORKFLOW_OWNER, 2, saved.workflow.latest.contentHash);
    expect([...harness.watcher.open.keys()]).toEqual(['/srv/next']);

    await harness.definitions.remove(id, WORKFLOW_OWNER);
    expect(harness.watcher.open.size).toBe(0);

    const boot = triggerHarness();
    await boot.active(files());
    boot.watcher.open.clear();
    boot.folders['watched'].clear();
    await boot.index.load();
    boot.folders.startAll();
    boot.folders.startAll();
    expect(boot.watcher.open.has(FOLDER)).toBe(true);
  });

  it('lets skip and the rate cut a loop of the run editing its own folder — S-250', async () => {
    const harness = triggerHarness();
    await harness.active(
      triggered(
        `trigger: { on: files.changed, workspace: ${FOLDER} }`,
        'limits: { maxRunsPerHour: 2 }',
      ),
    );
    for (let round = 0; round < 3; round += 1) {
      harness.watcher.change(FOLDER, { path: `r${String(round)}.ts`, change: 'modified' });
      harness.scheduler.advance(5_000);
      await new Promise((resolve) => setImmediate(resolve));
    }

    expect(harness.runs.runs.size).toBe(1);
    expect(harness.discarded.map((entry) => entry.reason)).toEqual(['concurrency', 'concurrency']);
  });

  it('fires with no connection open: the watch is the backend’s — S-251', async () => {
    const harness = triggerHarness();
    await harness.active(files());
    harness.watcher.change(FOLDER, { path: 'x', change: 'created' });
    harness.scheduler.advance(5_000);
    await new Promise((resolve) => setImmediate(resolve));

    expect(harness.runs.runs.size).toBe(1);
  });

  it('holds a fact of a folder while the switch is on, and runs it for its workflow when lifted', async () => {
    const harness = triggerHarness();
    const id = await harness.active(files());
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    harness.watcher.change(FOLDER, { path: 'a.ts', change: 'created' });
    harness.scheduler.advance(5_000);
    await new Promise((resolve) => setImmediate(resolve));
    expect(harness.runs.runs.size).toBe(0);

    await harness.definitions.setPaused(WORKFLOW_OWNER, false);
    expect([...harness.runs.runs.values()].map((run) => run.workflowId)).toEqual([id]);
  });

  it('ignores a workflow of another trigger, and a deactivation of one it does not watch', async () => {
    const harness = triggerHarness();
    const other = await harness.active(triggered('trigger: { on: manual }'));
    expect(harness.watcher.started).toBe(0);
    harness.folders.admit(other, { on: 'manual', where: null, fields: {} });
    await harness.folders.changed('nope');
    expect(harness.watcher.closed).toBe(0);
  });
});
