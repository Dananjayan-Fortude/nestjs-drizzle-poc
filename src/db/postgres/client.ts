import { Logger } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { withReplicas } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';

const logger = new Logger('PgClient');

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
 * Passing a plain connection string (`drizzle('postgresql://...')`) makes
 * Drizzle create the `pg.Pool` for you internally, using `pg`'s default
 * pool settings - convenient, but the Pool instance itself is never handed
 * back to you, so there's nowhere to attach `.on('error', ...)`.
 *
 * That matters because of how `pg.Pool` reports connection loss: when an
 * idle client in the pool loses its connection (e.g. the Postgres container
 * gets stopped), `pg.Pool` emits an `'error'` event on the *pool itself*,
 * completely independent of any in-flight query. If nothing is listening
 * for that event, it's an unhandled EventEmitter error - it can silently
 * disappear or crash the process, and either way you get no clear signal
 * that the DB went away. Drizzle adds no monitoring/retry logic of its own
 * on top of this; connection resilience is entirely `pg.Pool`'s behavior.
 *
 * So here we build each `pg.Pool` manually (instead of handing `drizzle()`
 * a bare string) purely to get a reference we can attach an error listener
 * to - turning that silent/unhandled event into a visible log line.
 */

// function createPoolWithConnectionStrings(connectionString: string, label: string): Pool {
//   const pool = new Pool({ connectionString });
//   pool.on('error', (err) => {
//     logger.error(`[${label}] pg pool error: ${err.message}`, err.stack);
//   });
//   pool.on('connect', () => {
//     logger.log(`[${label}] pg pool connected`);
//   });
//   pool.on('remove', () => {
//     logger.log(`[${label}] pg pool removed`);
//   });
//   pool.on('acquire', () => {
//     logger.log(`[${label}] pg pool acquired`);
//   });
//   return pool;
// }

// const writerPool = createPoolWithConnectionStrings(
//   'postgresql://ad_write:ad_write@localhost:5432/template_test',
//   'writer',
// );
// const readerPool = createPoolWithConnectionStrings(
//   'postgresql://ad_read:ad_read@localhost:5432/template_test',
//   'reader',
// );

function createPoolWithHostConfig(host: string, port: number, username: string, password: string, database: string, label: string): Pool {
  const pool = new Pool({
    host: host,
    port: port,
    user: username,
    password: password,
    database: database,
    max: 5, // max clients in the pool (pg default: 10)
    idleTimeoutMillis: 30000, // close idle clients after 30s
    connectionTimeoutMillis: 5000,
    ssl: false,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000, // send the first keepalive probe after 10s of socket idle
  });
  pool.on('error', (err) => {
    logger.error(`[${label}] pg pool error: ${err.message}`, err.stack);
  });
  pool.on('connect', () => {
    logger.log(`[${label}] pg pool connected`);
  });
  pool.on('remove', () => {
    logger.log(`[${label}] pg pool removed`);
  });
  pool.on('acquire', () => {
    logger.log(`[${label}] pg pool acquired`);
  });
  return pool;
}

const writerPool = createPoolWithHostConfig(
  'localhost',
  5432,
  'ad_write',
  'ad_write',
  'template_test',
  'writer'
);
const readerPool = createPoolWithHostConfig(
  'localhost',
  5432,
  'ad_read',
  'ad_read',
  'template_test',
  'reader'
);

const writer = drizzle(writerPool, { logger: true });
const reader = drizzle(readerPool, { logger: true });

/**
 * Exported so `db.module.ts` can run an explicit startup connectivity probe
 * (`pool.query('SELECT 1')`) against the raw pools during Nest's
 * `onModuleInit` lifecycle - see the comment on `DbModule` for why that's
 * needed (pg.Pool never connects eagerly on its own).
 */
export { writerPool, readerPool };

/**
 * This single pair of clients is created once, at module load time, and
 * re-used everywhere it's imported (see ./provider.ts -> dbProvider
 * `useValue: db`). So there's exactly one writer pool + one reader pool for
 * the whole app's lifetime - same sharing model as TypeORM's default
 * connection pool, just wired manually here instead of through a NestJS
 * dynamic module.
 *
 * NOTE: attaching `.on('error', ...)` makes connection loss *visible* (it
 * logs instead of silently vanishing/crashing), but it does not make the
 * app *detect* the DB is down proactively - nothing here pings Postgres on
 * an interval. The app only finds out when: (a) an idle client errors out
 * (logged above), or (b) an actual query is attempted against a dead pool.
 * A dedicated health-check endpoint (external to this file) would be the
 * way to proactively surface "DB unreachable" state - see the README's
 * "Future work" section; intentionally not implemented yet.
 */
const pgdb = withReplicas(writer, [reader]);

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
 * Reader/writer split - what's actually wired above.
 *
 * `writer` and `reader` are each their own independent `drizzle()` client -
 * meaning each has its own underlying `pg.Pool`/connection (built via
 * `createPool` above so both get the error listener). `withReplicas` doesn't
 * create a connection itself; it just wraps already-created clients and
 * routes calls between them:
 *
 *   - db.select() / .selectDistinct() / .selectDistinctOn() / .$count() /
 *     .query.* (relational API)  -> routed to one of the `replicas` array
 *     (random pick by default; pass a 3rd `getReplica` arg for custom
 *     logic, e.g. round-robin, or the weighted-random example above)
 *   - db.insert() / .update() / .delete() / .transaction() / .execute()
 *     -> always routed to `primary` (the writer)
 *
 * Repository code doesn't change at all - it keeps calling
 * `this.db.select()...` / `this.db.insert()...` as usual; the writer/reader
 * routing happens transparently inside the wrapped object. The wrapped
 * object also exposes `$primary` and `$replicas` directly, for cases like
 * forcing a read against the primary right after a write (read-your-own-
 * write consistency), since replicas can lag behind the writer.
 *
 * Transactions always go to `primary` - a transaction can't be split across
 * writer/reader connections.
 */

export type DB = typeof pgdb;

export default pgdb;
