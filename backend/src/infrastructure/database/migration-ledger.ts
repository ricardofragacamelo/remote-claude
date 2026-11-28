import type pg from 'pg';

import type { MigrationLedger } from '@application/diagnostics';
import { migrationFiles } from './migrator';

/**
 * The migrations this code ships and the ones the database recorded in `_migrations` (plan 18,
 * B-25) — what the health compares, so a database a newer backend migrated, or one a migration
 * never reached, says so in words.
 */
export class PoolMigrationLedger implements MigrationLedger {
  constructor(
    private readonly pool: pg.Pool,
    private readonly directory?: string,
  ) {}

  async read(): Promise<{
    readonly known: readonly string[];
    readonly applied: readonly string[];
  }> {
    const known = await migrationFiles(this.directory);
    const applied = await this.pool.query<{ name: string }>(
      'SELECT "name" FROM "_migrations" ORDER BY "name"',
    );

    return { known, applied: applied.rows.map((row) => row.name) };
  }
}
