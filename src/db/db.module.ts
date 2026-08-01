import { Global, Logger, Module, OnModuleInit } from '@nestjs/common';
import type { Pool } from 'pg';
import { dbProvider } from './provider';
import { readerPool, writerPool } from './client';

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
  providers: [dbProvider],
  exports: [dbProvider],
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
    await Promise.all([
      this._probe(writerPool, 'test-writer'),
      this._probe(readerPool, 'test-reader'),
    ]);
  }

  private async _probe(pool: Pool, label: string): Promise<void> {
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= MAX_CONNECT_ATTEMPTS; attempt++) {
      try {
        await pool.query('SELECT 1');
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
