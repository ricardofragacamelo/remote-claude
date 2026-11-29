import { describe, expect, it } from 'vitest';

import { RecordTurnUsageUseCase } from '@application/usage';
import { aTurn, stubRepository } from '../../../support/usage/usage-fixtures';

/** A promise and the function that settles it, for a write the test decides when to finish. */
function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe('RecordTurnUsageUseCase — plan 16, B-07, B-08', () => {
  it('writes the turn and says whether it was new — S-27', async () => {
    const repository = stubRepository();
    repository.record.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const recording = new RecordTurnUsageUseCase(repository);

    await expect(recording.execute(aTurn())).resolves.toBe(true);
    await expect(recording.execute(aTurn())).resolves.toBe(false);
  });

  it('lets the admission wait for the write of the turn that just ended — D-21', async () => {
    const repository = stubRepository();
    const write = deferred<boolean>();
    repository.record.mockReturnValue(write.promise);
    const recording = new RecordTurnUsageUseCase(repository);

    const writing = recording.execute(aTurn());
    let settled = false;
    const waiting = recording.settled('auth|alice').then(() => {
      settled = true;
    });

    await Promise.resolve();
    expect(settled).toBe(false);

    write.resolve(true);
    await writing;
    await waiting;
    expect(settled).toBe(true);
  });

  it('does not make another user wait, and settles even when the write failed', async () => {
    const repository = stubRepository();
    const write = deferred<boolean>();
    repository.record.mockReturnValue(write.promise);
    const recording = new RecordTurnUsageUseCase(repository);

    const writing = recording.execute(aTurn());
    await expect(recording.settled('auth|bob')).resolves.toBeUndefined();

    write.reject(new Error('database down'));
    await expect(writing).rejects.toThrow('database down');
    await expect(recording.settled('auth|alice')).resolves.toBeUndefined();
  });

  it('waits for every write of the user in flight, two turns at once — D-21', async () => {
    const repository = stubRepository();
    const first = deferred<boolean>();
    const second = deferred<boolean>();
    repository.record.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const recording = new RecordTurnUsageUseCase(repository);

    const writes = [recording.execute(aTurn()), recording.execute(aTurn({ turnId: 'turn-2' }))];
    let settled = false;
    first.resolve(true);
    await writes[0];
    const waiting = recording.settled('auth|alice').then(() => {
      settled = true;
    });

    await Promise.resolve();
    expect(settled).toBe(false);

    second.resolve(true);
    await Promise.all([...writes, waiting]);
    expect(settled).toBe(true);
  });

  it('asks the repository for the baseline of a conversation — D-02', async () => {
    const repository = stubRepository();
    repository.latestBaseline.mockResolvedValue({ v: 1, models: {} });
    const recording = new RecordTurnUsageUseCase(repository);

    await expect(recording.baselineOf('claude', 'conv-1')).resolves.toEqual({ v: 1, models: {} });
    expect(repository.latestBaseline).toHaveBeenCalledWith('claude', 'conv-1');
  });
});
