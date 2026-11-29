import { describe, expect, it, vi } from 'vitest';

import type { AdmitTurnUseCase } from '@application/usage';
import { BlockingBudgetsLoader } from '@infra/jobs/blocking-budgets.loader';
import { RecordingLogger } from '../../../support/fakes/recording-logger';

function aLoader(load: () => Promise<void>) {
  const log = new RecordingLogger();
  const admission = { load: vi.fn(load) } as unknown as AdmitTurnUseCase;
  return { loader: new BlockingBudgetsLoader(admission, log.logger), admission, log };
}

/** Who has a blocking budget, read at boot — what a failing database later refuses (S-104). */
describe('BlockingBudgetsLoader — plan 16, S-104', () => {
  it('loads who has a blocking budget when the application comes up', async () => {
    const { loader, admission, log } = aLoader(() => Promise.resolve());

    await loader.onApplicationBootstrap();

    expect(admission.load).toHaveBeenCalledTimes(1);
    expect(log.withOp('usage.blockingBudgets.load')).toEqual([]);
  });

  it('logs a load that failed at error, and lets the application come up — S-104', async () => {
    const { loader, log } = aLoader(() => Promise.reject(new Error('the database is gone')));

    await expect(loader.onApplicationBootstrap()).resolves.toBeUndefined();

    expect(log.withOp('usage.blockingBudgets.load')).toEqual([
      expect.objectContaining({ level: 'error', layer: 'infrastructure' }),
    ]);
  });
});
