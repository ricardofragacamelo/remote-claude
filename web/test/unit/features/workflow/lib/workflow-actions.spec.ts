import { describe, expect, it, vi } from 'vitest';

import { primaryActionOf, workflowRowActions } from '@/features/workflow/lib/workflow-actions';
import { aSummary } from '../../../../support/workflow-definitions';

/** Every handler, each telling its name and the workflow it got. */
function handlers() {
  const told: [string, string][] = [];
  const tell = (name: string) => vi.fn(({ id }: { id: string }) => told.push([name, id]));
  return {
    told,
    onEdit: tell('edit'),
    onReview: tell('review'),
    onRun: tell('run'),
    onDeactivate: tell('deactivate'),
    onExport: tell('export'),
    onExportTo: tell('exportTo'),
    onDelete: tell('delete'),
  };
}

const ids = (actions: readonly { id: string }[]) =>
  actions.map((action) => action.id.replace('workflow.', ''));

describe('what a row of the workflows does — plan 32, D-85, S-268', () => {
  it.each([
    ['active', {}, ['edit', 'run', 'deactivate', 'export', 'exportTo', 'delete'], 'run'],
    [
      'with a newer version to review',
      { latestVersion: 2 },
      ['edit', 'run', 'activate', 'deactivate', 'export', 'exportTo', 'delete'],
      'activate',
    ],
    [
      'active, its newer version invalid',
      { latestVersion: 2, valid: false },
      ['edit', 'run', 'deactivate', 'export', 'exportTo', 'delete'],
      'run',
    ],
    [
      'inactive',
      { activeVersion: null },
      ['edit', 'activate', 'export', 'exportTo', 'delete'],
      'activate',
    ],
    [
      'invalid',
      { activeVersion: null, valid: false },
      ['edit', 'why', 'export', 'exportTo', 'delete'],
      'why',
    ],
  ])(
    '%s: only what it allows, and the one its state asks for',
    (_what, overrides, all, primary) => {
      const workflow = aSummary('w1', overrides);
      const actions = workflowRowActions(workflow, handlers());

      expect(ids(actions)).toEqual(all);
      expect(primaryActionOf(workflow, actions)?.id).toBe(`workflow.${primary}`);
    },
  );

  it('each runs its own handler, with the workflow of its row', () => {
    const { told, ...does } = handlers();
    const workflow = aSummary('w1', { latestVersion: 2 });

    for (const action of workflowRowActions(workflow, does)) {
      expect(action.available()).toBe(true);
      action.run();
    }
    for (const action of workflowRowActions(
      aSummary('w2', { activeVersion: null, valid: false }),
      does,
    )) {
      action.run();
    }
    expect(told.slice(0, 7).map(([name]) => name)).toEqual([
      'edit',
      'run',
      'review',
      'deactivate',
      'export',
      'exportTo',
      'delete',
    ]);
    expect(told.slice(7)).toContainEqual(['review', 'w2']);
  });

  it('has no "open editor" where there is none to open', () => {
    const { onReview, onRun, onDeactivate, onExport, onExportTo, onDelete } = handlers();
    const rest = { onReview, onRun, onDeactivate, onExport, onExportTo, onDelete };

    expect(ids(workflowRowActions(aSummary('w1'), rest))).not.toContain('edit');
  });
});
