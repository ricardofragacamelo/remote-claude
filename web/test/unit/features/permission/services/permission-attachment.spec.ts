import { describe, expect, it } from 'vitest';

import { permissionQueueOf } from '@/features/permission';
import { intoQueue } from '@/features/permission/services/permission-attachment';

describe('the subscriber that feeds the queue of a session — plan 31, D-26', () => {
  it('resumes from the start, and resets the queue on a gap', () => {
    const subscriber = intoQueue('ses-gap');
    const queue = permissionQueueOf('ses-gap');
    queue.getState().saveDraft('r1', { step: 2, selected: {}, other: {} });

    expect(subscriber.lastSeq()).toBe(0);
    subscriber.onGap(null);

    expect(queue.getState().pending).toEqual([]);
  });
});
