import { defineConfig } from "drizzle-kit";

/**
 * `drizzle.config.ts` (project root) already holds the Postgres config and
 * remains the implicit default drizzle-kit picks up when no `--config` flag
 * is passed - it wasn't renamed here to avoid disturbing an existing file.
 * This file just re-exports it under a name that pairs explicitly with
 * `drizzle.mysql.config.ts`, so both dialects can be targeted the same way:
 *
 *   npx drizzle-kit push --config=drizzle.pg.config.ts
 *   npx drizzle-kit push --config=drizzle.mysql.config.ts
 */
export default defineConfig({
    out: './drizzle',
    schema: ['./src/db/pg/schema.ts'],
    dialect: 'postgresql',
    dbCredentials: {
        database: 'template_test',
        host: 'localhost',
        password: 'admin',
        user: 'admin',
        port: 5432,
        ssl: false
    }
})


