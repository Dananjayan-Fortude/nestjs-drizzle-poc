/**
 * Strategy pattern for `DbModule`'s startup connectivity probe (see
 * db.module.ts). Each database engine (Postgres, MySQL, ...) gets its own
 * class implementing this interface, so `_probe()` never has to depend on a
 * specific driver's `Pool` type directly - it only ever talks to this
 * interface.
 *
 * This sidesteps a real TypeScript limitation: `pg`'s `Pool.query` and
 * `mysql2/promise`'s `Pool.query` are both overloaded with several call
 * signatures, and TypeScript can't synthesize a single callable signature
 * for a union of two differently-shaped overloaded methods. Typing a
 * parameter as `pool: PgPool | MySqlPool` and then calling `pool.query(...)`
 * fails with "This expression is not callable. Each member of the union
 * type ... has signatures, but none of those signatures are compatible
 * with each other." Wrapping each pool in its own strategy means
 * `.query()` is only ever invoked against one concrete type at a time -
 * the problematic union of overloads never has to form.
 *
 * Adding a third database engine later just means adding one more strategy
 * class that implements this interface - `DbModule` itself doesn't change.
 */
export interface ConnectionProbeStrategy {
  /** Identifies this connection in log lines, e.g. 'pg-writer', 'mysql-reader'. */
  readonly label: string;

  /** Runs `sql` against this strategy's underlying pool/connection. */
  query(sql: string): Promise<unknown>;
}
