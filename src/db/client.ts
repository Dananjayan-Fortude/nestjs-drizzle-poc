import { drizzle } from 'drizzle-orm/node-postgres';
import { withReplicas } from 'drizzle-orm/pg-core';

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
// use this if you don't need read/write split and just want a single connection pool
// const db = drizzle('postgresql://admin:admin@localhost:5432/template_test', {
//   logger: true,
// });

const writer = drizzle(
  'postgresql://ad_write:ad_write@localhost:5432/template_test',
  { logger: true },
);
const reader = drizzle(
  'postgresql://ad_read:ad_read@localhost:5432/template_test',
  { logger: true },
);

const db = withReplicas(writer, [reader]);

// NOTE: implementing weighted random selection of replicas, if you want to do that instead of the default uniform random selection.(https://orm.drizzle.team/docs/latest-releases/drizzle-orm-v0290#-read-replicas-support)
// const db = withReplicas(primaryDb, [read1, read2], (replicas) => {
//     const weight = [0.7, 0.3];
//     let cumulativeProbability = 0;
//     const rand = Math.random();

//     for (const [i, replica] of replicas.entries()) {
//       cumulativeProbability += weight[i]!;
//       if (rand < cumulativeProbability) return replica;
//     }
//     return replicas[0]!
// });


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

/**
 * Reader/writer split (not used here, but this is how you'd do it):
 *
 *   import { withReplicas } from 'drizzle-orm/pg-core';
 *
 *   const writer = drizzle('postgresql://admin:admin@writer-host:5432/template_test', { logger: true });
 *   const reader = drizzle('postgresql://admin:admin@reader-host:5432/template_test', { logger: true });
 *
 *   const db = withReplicas(writer, [reader]);
 *
 * `writer` and `reader` are each their own independent `drizzle()` client -
 * meaning each has its own underlying `pg.Pool`/connection, exactly like the
 * single `db` above, just two of them (or more, if you pass several
 * replicas). `withReplicas` doesn't create a connection itself; it just
 * wraps already-created clients and routes calls between them:
 *
 *   - db.select() / .selectDistinct() / .selectDistinctOn() / .$count() /
 *     .query.* (relational API)  -> routed to one of the `replicas` array
 *     (random pick by default; pass a 3rd `getReplica` arg for custom
 *     logic, e.g. round-robin)
 *   - db.insert() / .update() / .delete() / .transaction() / .execute()
 *     -> always routed to `primary` (the writer)
 *
 * Repository code doesn't change at all - you keep calling
 * `this.db.select()...` / `this.db.insert()...` as usual; the writer/reader
 * routing happens transparently inside the wrapped object. The wrapped
 * object also exposes `$primary` and `$replicas` directly, for cases like
 * forcing a read against the primary right after a write (read-your-own-
 * write consistency), since replicas can lag behind the writer.
 *
 * Transactions always go to `primary` - a transaction can't be split across
 * writer/reader connections.
 */

export type DB = typeof db;

export default db;
