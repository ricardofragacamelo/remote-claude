import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';

import { applyChange, reloadBox } from '@/features/decisions/hooks/decision-cache';
import { decisionKeys } from '@/features/decisions/lib/decision-keys';
import { toDecision } from '@/features/decisions/services/decision.service';
import type { DecisionBox } from '@/features/decisions/types/decision';
import { aDecisionPayload, aProjectedPayload } from '../../../../support/decisions';

const run = toDecision(aDecisionPayload('run', { blocks: 'run' }));
const item = toDecision(aDecisionPayload('item', { blocks: 'item' }));
const request = toDecision(aProjectedPayload('r1'));

function aCache(items = [run, item]): QueryClient {
  const client = new QueryClient();
  client.setQueryData<DecisionBox>(decisionKeys.open(), { items, open: items.length });
  return client;
}

describe('a change of the box, applied without reading it again — B-12', () => {
  it('puts what opened at the end of its group, and counts it', () => {
    const client = aCache();
    applyChange(client, 'opened', request);
    applyChange(client, 'opened', toDecision(aDecisionPayload('rest', { blocks: null })));

    expect(client.getQueryData<DecisionBox>(decisionKeys.open())).toMatchObject({
      open: 4,
      items: [{ id: 'run' }, { id: 'permission:r1' }, { id: 'item' }, { id: 'rest' }],
    });
    expect(client.getQueryData(decisionKeys.one('permission:r1'))).toBe(request);
  });

  it('takes out what was answered or withdrawn, and never doubles one opened twice', () => {
    const client = aCache();
    client.setQueryData(decisionKeys.recent(), { items: [item], nextCursor: null });
    applyChange(client, 'opened', run);
    applyChange(client, 'answered', { ...item, status: 'answered' });

    expect(client.getQueryData<DecisionBox>(decisionKeys.open())).toEqual({
      items: [run],
      open: 1,
    });
    expect(client.getQueryData(decisionKeys.recent())).toEqual({
      items: [{ ...item, status: 'answered' }],
      nextCursor: null,
    });
  });

  it('leaves an unread box unread, and reads everything again when stale', async () => {
    const client = new QueryClient();
    applyChange(client, 'superseded', run);
    expect(client.getQueryData(decisionKeys.open())).toBeUndefined();

    client.setQueryData(decisionKeys.one('x'), run);
    reloadBox(client);
    await Promise.resolve();
    expect(client.getQueryState(decisionKeys.one('x'))?.isInvalidated).toBe(true);
  });
});
