import { describe, expect, it } from 'vitest';

import { DrizzleRunSnapshots } from '@adapter/outbound/persistence/workflow/drizzle-run-snapshots';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';

/** A context whose database refuses every transaction with [reason]. */
function down(reason: unknown): PersistenceContext {
  return {
    db: { transaction: () => Promise.reject(reason) },
    logger: new RecordingLogger().logger,
    clock: { now: () => new Date(0) },
  } as unknown as PersistenceContext;
}

describe('a snapshot that cannot be opened — plan 33, B-05', () => {
  it('fails with what the database said, never hangs', async () => {
    await expect(
      new DrizzleRunSnapshots(down(new Error('db down'))).open('r1', 'u'),
    ).rejects.toThrow('db down');
    await expect(new DrizzleRunSnapshots(down('refused')).open('r1', 'u')).rejects.toThrow(
      'refused',
    );
  });
});
