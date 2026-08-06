import type { Pool } from 'mysql2/promise';
import type { ConnectionProbeStrategy } from '../connection-probe.strategy';

/**
 * MySQL implementation of `ConnectionProbeStrategy`. Wraps a single
 * `mysql2/promise` pool (writer or reader) so `DbModule`'s `_probe()` can
 * call `.query()` without ever needing to know it's talking to MySQL
 * specifically.
 */
export class MySqlConnectionProbeStrategy implements ConnectionProbeStrategy {
  constructor(
    private readonly pool: Pool,
    readonly label: string,
  ) {}

  query(sql: string): Promise<unknown> {
    return this.pool.query(sql);
  }
}
