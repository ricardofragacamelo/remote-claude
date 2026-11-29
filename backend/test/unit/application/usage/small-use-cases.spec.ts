import { describe, expect, it, vi } from 'vitest';

import {
  EXPORT_MAX_ROWS,
  ExportUsageUseCase,
  PURGE_BATCH,
  PurgeUsageUseCase,
  QueryUsageUseCase,
  UsageSettingsUseCases,
} from '@application/usage';
import type { UsageSettingsRepository } from '@application/usage';
import { UsageExportTooLargeError, UsageTimeZoneUnknownError } from '@domain/usage';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { stubRepository } from '../../../support/usage/usage-fixtures';

const NOW = new Date('2026-11-29T15:00:00.000Z');

function settingsRepository(timeZone: string | null = null): UsageSettingsRepository {
  return {
    read: vi.fn().mockResolvedValue({ timeZone, rate: null }),
    save: vi
      .fn()
      .mockImplementation((_user: string, value: { timeZone: string }) =>
        Promise.resolve({ timeZone: value.timeZone, rate: null }),
      ),
  };
}

describe('UsageSettingsUseCases — plan 16, B-13', () => {
  it('refuses a zone the database does not know — S-63', async () => {
    const settings = new UsageSettingsUseCases(settingsRepository(), {
      isKnown: vi.fn().mockResolvedValue(false),
    });

    await expect(
      settings.update('auth|alice', { timeZone: 'Mars/Olympus', rate: null }),
    ).rejects.toBeInstanceOf(UsageTimeZoneUnknownError);
  });

  it('saves a known zone and reads it back', async () => {
    const repository = settingsRepository('UTC');
    const settings = new UsageSettingsUseCases(repository, {
      isKnown: vi.fn().mockResolvedValue(true),
    });

    await expect(
      settings.update('auth|alice', { timeZone: 'America/Sao_Paulo', rate: null }),
    ).resolves.toEqual({ timeZone: 'America/Sao_Paulo', rate: null });
    await expect(settings.read('auth|alice')).resolves.toEqual({ timeZone: 'UTC', rate: null });
  });
});

describe('PurgeUsageUseCase — plan 16, B-12', () => {
  it('removes in batches until a batch comes back short, from the cutoff of the retention — S-60, S-61', async () => {
    const repository = stubRepository();
    repository.purgeBefore.mockResolvedValueOnce(PURGE_BATCH).mockResolvedValueOnce(3);
    const purge = new PurgeUsageUseCase(repository, new FixedClock(NOW));

    await expect(purge.execute(90)).resolves.toBe(PURGE_BATCH + 3);
    expect(repository.purgeBefore).toHaveBeenCalledWith(
      new Date('2026-08-31T15:00:00.000Z'),
      PURGE_BATCH,
    );
    expect(repository.purgeBefore).toHaveBeenCalledTimes(2);
  });

  it('removes nothing the second time — S-62', async () => {
    const repository = stubRepository();
    repository.purgeBefore.mockResolvedValue(0);

    await expect(new PurgeUsageUseCase(repository, new FixedClock(NOW)).execute(90)).resolves.toBe(
      0,
    );
  });
});

describe('ExportUsageUseCase — plan 16, B-10, D-10', () => {
  function exporter(count: number): {
    exporting: ExportUsageUseCase;
    repository: ReturnType<typeof stubRepository>;
  } {
    const repository = stubRepository();
    repository.exportCount.mockResolvedValue(count);
    repository.exportRows.mockReturnValue([]);
    const clock = new FixedClock(NOW);
    const queries = new QueryUsageUseCase(
      repository,
      settingsRepository('America/Sao_Paulo'),
      { titleOf: vi.fn() },
      clock,
    );
    return { exporting: new ExportUsageUseCase(repository, queries, clock), repository };
  }

  const QUERY = { from: '2026-11-01', to: '2026-11-29', timeZone: null, models: [], folder: null };

  it('refuses past the ceiling before the first byte — S-51', async () => {
    const { exporting } = exporter(EXPORT_MAX_ROWS + 1);

    await expect(exporting.execute('auth|alice', QUERY, 'turn')).rejects.toBeInstanceOf(
      UsageExportTooLargeError,
    );
  });

  it('names the file by the period, the zone and the level, and streams the rows', async () => {
    const { exporting, repository } = exporter(EXPORT_MAX_ROWS);
    const exported = await exporting.execute('auth|alice', QUERY, 'day');

    expect(exported.fileName).toBe('usage-2026-11-01-2026-11-29-America-Sao_Paulo-day.csv');
    expect(exported.timeZone).toBe('America/Sao_Paulo');
    expect(repository.exportRows).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'auth|alice', from: new Date('2026-11-01T03:00:00.000Z') }),
      'day',
      'America/Sao_Paulo',
    );
  });
});
