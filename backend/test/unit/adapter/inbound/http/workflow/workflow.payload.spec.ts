import { describe, expect, it } from 'vitest';

import { toListPayload } from '@adapter/inbound/http/workflow/workflow.payload';
import { versionOfIfMatch } from '@adapter/inbound/http/workflow/workflow.dto';
import type { StoredVersion } from '@application/workflow';
import { WORKFLOW_NOW, aVersion } from '../../../../../support/builders/workflow.builder';

function stored(parsed: StoredVersion['parsed']): StoredVersion {
  return { ...aVersion(), parsed, workflowId: 'w1', number: 1 };
}

describe('the list of workflows, as the contract says it — S-58', () => {
  it('marks a workflow that conflicted with others, and only that one — plan 35, S-109', () => {
    const workflow = (id: string) => ({
      id,
      name: id.toUpperCase(),
      latest: stored({ trigger: { on: 'session.questionAsked' } }),
      active: null,
      lastRun: null,
      updatedAt: WORKFLOW_NOW,
    });

    const payload = toListPayload(
      { items: [workflow('a'), workflow('b')], paused: false, held: 0 },
      (id) => (id === 'a' ? [{ workflowId: 'c', workflowName: 'C' }] : []),
    );

    expect(payload.items[0]?.conflictsWith).toEqual([{ workflowId: 'c', workflowName: 'C' }]);
    expect(payload.items[1]).not.toHaveProperty('conflictsWith');
  });

  it('names the trigger of the latest version, and the last run when there is one', () => {
    const payload = toListPayload({
      items: [
        {
          id: 'w1',
          name: 'A',
          latest: stored({ trigger: { on: 'session.closed' } }),
          active: null,
          lastRun: { id: 'r1', status: 'running', startedAt: WORKFLOW_NOW },
          updatedAt: WORKFLOW_NOW,
        },
        {
          id: 'w2',
          name: 'B',
          latest: stored({ trigger: 'odd' }),
          active: null,
          lastRun: { id: 'r2', status: 'queued', startedAt: null },
          updatedAt: WORKFLOW_NOW,
        },
        {
          id: 'w3',
          name: 'C',
          latest: stored(null),
          active: null,
          lastRun: null,
          updatedAt: WORKFLOW_NOW,
        },
        {
          id: 'w4',
          name: 'D',
          latest: stored({ trigger: { on: 3 } }),
          active: null,
          lastRun: null,
          updatedAt: WORKFLOW_NOW,
        },
      ],
      paused: false,
      held: 0,
    });

    expect(payload.items.map((item) => item.trigger)).toEqual(['session.closed', '', '', '']);
    expect(payload.items[0]?.lastRun).toEqual({
      id: 'r1',
      status: 'running',
      startedAt: WORKFLOW_NOW.toISOString(),
    });
    expect(payload.items[1]?.lastRun?.startedAt).toBeNull();
  });
});

describe('the version an If-Match names — D-03', () => {
  it('reads it bare, quoted or weak, absent as null, and anything else as not one', () => {
    expect(versionOfIfMatch('3')).toBe(3);
    expect(versionOfIfMatch('"12"')).toBe(12);
    expect(versionOfIfMatch('W/"4"')).toBe(4);
    expect(versionOfIfMatch(undefined)).toBeNull();
    expect(versionOfIfMatch('*')).toBeUndefined();
  });
});
