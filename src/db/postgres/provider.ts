import { Inject } from '@nestjs/common';
import pgdb from './client';

/**
 * Why a token instead of injecting `DB` (the type) directly:
 *
 * Nest's DI resolves providers by token, and by default that token is a
 * class constructor (e.g. `EmployeeRepository`). Our Drizzle client isn't a
 * class - it's a plain object returned by `drizzle(...)` in client.ts - so
 * there's no class constructor Nest could use as a lookup key. We need an
 * explicit token (a string or symbol) to stand in for "the drizzle client"
 * in the DI container.
 */
export const DB_PROVIDER = 'PgDbProvider';

/**
 * Parameter decorator shorthand for `@Inject(DB_PROVIDER)`.
 *
 * Used on constructor params, e.g.:
 *   constructor(@InjectPgDb() private readonly db: DB) {}
 *
 * `DB` (imported as `import type { DB } from './client'`) only gives you
 * compile-time typing for `db` - it has no effect on what Nest actually
 * injects at runtime. `@InjectPgDb()` is what tells Nest's container which
 * provider to hand over (the one registered under `DB_PROVIDER` below).
 */
export const InjectPgDb = () => Inject(DB_PROVIDER);

/**
 * The actual provider registration consumed by `db.module.ts`.
 *
 * `useValue: db` means Nest doesn't construct anything here - it just hands
 * out the same already-created `db` instance (the singleton Drizzle client
 * + its underlying pg.Pool from client.ts) to every consumer that asks for
 * `DB_PROVIDER`. There is no factory, no async setup, and no per-request
 * instantiation - it's one shared object for the whole app's lifetime.
 */
export const dbProvider = {
  provide: DB_PROVIDER,
  useValue: pgdb,
};
