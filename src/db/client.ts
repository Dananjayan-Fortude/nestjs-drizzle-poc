import { drizzle } from 'drizzle-orm/node-postgres';

/**
 * How `drizzle()` builds a connection, under the hood
 * (see node_modules/drizzle-orm/node-postgres/driver.js):
 *
 *   function drizzle(...params) {
 *     if (typeof params[0] === "string") {
 *       const instance = new pg.Pool({ connectionString: params[0] });
 *       return construct(instance, params[1]);
 *     }
 *     ...
 *   }
 *
 * When the first argument is a plain connection string (like below), Drizzle
 * does NOT talk to Postgres directly. It creates a `pg.Pool` for you
 * internally (`new pg.Pool({ connectionString })`) using `pg`'s default pool
 * settings - default max 10 clients, no custom idle/connection timeouts, no
 * SSL config, etc. This is the "auto pool" mode: convenient, but you don't
 * get to tune anything about the pool itself.
 *
 * This single `db` const is created once, at module load time, and re-used
 * everywhere it's imported (see ./provider.ts -> dbProvider `useValue: db`).
 * So there's exactly one pool for the whole app's lifetime - same sharing
 * model as TypeORM's default single connection pool, just wired manually
 * here instead of through a NestJS dynamic module.
 */
const db = drizzle('postgresql://admin:admin@localhost:5432/template_test', {
  logger: true,
});

/**
 * Custom pool creation (not used here, but this is the escape hatch):
 *
 *   import { Pool } from 'pg';
 *
 *   const pool = new Pool({
 *     host: 'localhost',
 *     port: 5432,
 *     user: 'admin',
 *     password: 'admin',
 *     database: 'template_test',
 *     max: 20,                 // max clients in the pool (pg default: 10)
 *     idleTimeoutMillis: 30000,// close idle clients after 30s
 *     connectionTimeoutMillis: 5000,
 *     ssl: false,
 *   });
 *
 *   const db = drizzle(pool, { logger: true });
 *
 * Passing an actual `pg.Pool` (or `pg.Client`) instance as the first argument
 * makes Drizzle skip its internal `new pg.Pool(...)` entirely and just wrap
 * the pool you built (see the `construct(instance, params[1])` call for the
 * non-string branch in driver.js). Reach for this whenever you need pool
 * tuning, SSL options, or connection/idle timeouts that the plain
 * connection-string form can't express.
 */

export type DB = typeof db;

export default db;
