import type { Pool } from 'pg';
import type { ConnectionProbeStrategy } from '../connection-probe.strategy';

/**
 * Postgres implementation of `ConnectionProbeStrategy`. Wraps a single `pg`
 * pool (writer or reader) so `DbModule`'s `_probe()` can call `.query()`
 * without ever needing to know it's talking to Postgres specifically.
 */
export class PgConnectionProbeStrategy implements ConnectionProbeStrategy {
  constructor(
    private readonly pool: Pool,
    readonly label: string,
  ) {}

  query(sql: string): Promise<unknown> {
    return this.pool.query(sql);
  }
}
