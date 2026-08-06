import { defineConfig } from 'drizzle-kit';

/**
 * MySQL config - the counterpart to drizzle.pg.config.ts. Credentials match
 * src/db/mysql/client.ts. Invoke explicitly:
 *
 *   npx drizzle-kit push --config=drizzle.mysql.config.ts
 *
 * `out` is namespaced under ./drizzle/mysql so this dialect's migration
 * history/snapshots stay separate from the Postgres ones.
 */
export default defineConfig({
  out: './drizzle/mysql',
  schema: ['./src/db/mysql/schema.ts'],
  dialect: 'mysql',
  dbCredentials: {
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: 'admin',
    database: 'test',
  },
});
