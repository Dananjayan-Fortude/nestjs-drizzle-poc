import { Global, Logger, Module, OnModuleInit } from '@nestjs/common';
import { dbProvider } from './postgres/provider';
import { readerPool as pgReaderPool, writerPool as pgWriterPool } from './postgres/client';
import { mysqlDbProvider } from './mysql/provider';
import { writerPool as mysqlWriterPool,  readerPool as mysqlReaderPool} from './mysql/client';
import type { ConnectionProbeStrategy } from './connection-probe.strategy';
import { PgConnectionProbeStrategy } from './postgres/pg-connection-probe.strategy';
import { MySqlConnectionProbeStrategy } from './mysql/mysql-connection-probe.strategy';

/** Matches TypeORM's default `retryAttempts` (10) / `retryDelay` (3000ms) options. */
const MAX_CONNECT_ATTEMPTS = 10;
const RETRY_DELAY_MS = 3000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Registers the Drizzle client (`dbProvider`, see provider.ts) as a NestJS
 * provider and makes it available app-wide.
 *
 * `@Global()` means any other module can inject `DB_PROVIDER` via
 * `@InjectDb()` without importing `DbModule` directly - only the root
 * `AppModule` needs to import `DbModule` once (see app.module.ts). Without
 * `@Global()`, every feature module that wants DB access (EmployeeModule,
 * etc.) would have to import `DbModule` itself.
 *
 * `exports: [dbProvider]` is what actually makes the provider visible
 * outside this module - `providers` alone only registers it for use inside
 * `DbModule`.
 */
@Global()
@Module({
  providers: [dbProvider,mysqlDbProvider],
  exports: [dbProvider, mysqlDbProvider],
})
export class DbModule implements OnModuleInit {
  private readonly logger = new Logger(DbModule.name);

  /**
   * Startup connectivity probe.
   *
   * This is the thing TypeORM gives you for free (via
   * `dataSource.initialize()` running as part of its own module bootstrap,
   * with its own `retryAttempts`/`retryDelay` options) and Drizzle + a bare
   * `pg.Pool` does not: an explicit, eager, *retried* attempt to reach
   * Postgres the moment the app starts, so a slow-to-come-up DB (e.g. a
   * docker-compose Postgres that's still initializing) gets a real chance
   * to become reachable before we give up, instead of failing on the very
   * first try.
   *
   * `pg.Pool` never opens a connection until something actually checks out
   * a client (see client.ts) - so without this hook, starting the app with
   * Postgres down produces zero errors, zero logs, nothing, until some
   * repository method happens to run a query. `onModuleInit` runs once,
   * during Nest's bootstrap, before the app starts accepting requests -
   * exactly where TypeORM's own connection attempt happens.
   */
  async onModuleInit() {
    // One strategy instance per connection - adding a third database engine
    // later just means adding another ConnectionProbeStrategy implementation
    // and pushing its instances in here; `_probe()` itself never changes.
    const strategies: ConnectionProbeStrategy[] = [
      new PgConnectionProbeStrategy(pgWriterPool, 'pg-writer'),
      new PgConnectionProbeStrategy(pgReaderPool, 'pg-reader'),
      new MySqlConnectionProbeStrategy(mysqlWriterPool, 'mysql-writer'),
      new MySqlConnectionProbeStrategy(mysqlReaderPool, 'mysql-reader'),
    ];
    await Promise.all(strategies.map((strategy) => this._probe(strategy)));
  }

  private async _probe(strategy: ConnectionProbeStrategy): Promise<void> {
    const { label } = strategy;
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= MAX_CONNECT_ATTEMPTS; attempt++) {
      try {
        await strategy.query('SELECT 1');
        this.logger.log(
          `[${label}] database connection OK (attempt ${attempt}/${MAX_CONNECT_ATTEMPTS})`,
        );
        return;
      } catch (err) {
        lastError = err as Error;
        this.logger.error(
          `[${label}] connection attempt ${attempt}/${MAX_CONNECT_ATTEMPTS} failed: ${lastError.stack}`,
        );
        if (attempt < MAX_CONNECT_ATTEMPTS) {
          await sleep(RETRY_DELAY_MS);
        }
      }
    }

    // Exhausted all attempts - re-throw so Nest's bootstrap fails loudly
    // (the same fail-fast behavior TypeORM gives you by default) instead of
    // the app starting up and quietly serving requests it can't fulfil.
    this.logger.error(
      `[${label}] giving up after ${MAX_CONNECT_ATTEMPTS} attempts`,
    );
    throw lastError;
  }
}
