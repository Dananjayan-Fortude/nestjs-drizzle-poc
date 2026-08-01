# nestjs-drizzle-poc

A small NestJS proof-of-concept for wiring up [Drizzle ORM](https://orm.drizzle.team) with PostgreSQL, without any third-party NestJS-Drizzle wrapper package — just the official `drizzle-orm` / `drizzle-kit` packages plumbed in by hand through a custom provider.

## Tech stack

- [NestJS](https://nestjs.com) 11
- [Drizzle ORM](https://orm.drizzle.team) (`drizzle-orm`) + [Drizzle Kit](https://orm.drizzle.team/docs/kit-overview) (`drizzle-kit`) for schema, queries, and migrations
- PostgreSQL via `node-postgres` (`pg`)

## Prerequisites

- Node.js
- A running PostgreSQL instance

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Make sure Postgres is reachable with the credentials used in `drizzle.config.ts` and `src/db/client.ts` (currently `admin` / `admin` @ `localhost:5432/template_test`). Update both files if your local setup differs.
3. Push the schema to the database:
   ```bash
   npx drizzle-kit push
   ```

## Project structure

```
src/
  db/
    schema.ts        # table definitions (employee, project) + pg enums
    client.ts         # creates the Drizzle client (drizzle() -> pg.Pool under the hood)
    provider.ts       # DB_PROVIDER token + @InjectDb() decorator for DI
    db.module.ts      # global module exposing the DB provider app-wide
  employee/
    employee.module.ts
    employee.controller.ts
    employee.service.ts
    repository/
      employee.repository.ts   # Drizzle queries (query-builder + raw sql examples)
```

## Database layer (`src/db`)

### `client.ts` — creating the Drizzle client

Calling `drizzle()` with a plain connection string (`drizzle('postgresql://...')`) doesn't talk to Postgres directly — it creates a `pg.Pool` for you internally, using `pg`'s default pool settings, and never hands the `Pool` instance back to you. That's a problem for error visibility: when an idle client in the pool loses its connection (e.g. the Postgres container gets stopped), `pg.Pool` emits an `'error'` event on the pool itself, independent of any in-flight query — and with no `Pool` reference, there's nowhere to attach a listener for it. Left unhandled, that event can silently vanish or crash the process with no clear signal that the DB went away. Drizzle adds no monitoring/retry logic of its own on top of this either — connection resilience is entirely `pg.Pool`'s behavior.

Because of that, `client.ts` builds each pool manually instead of passing a bare string to `drizzle()`:

```ts
function createPool(connectionString: string, label: string): Pool {
  const pool = new Pool({ connectionString });
  pool.on('error', (err) => {
    logger.error(`[${label}] pg pool error: ${err.message}`, err.stack);
  });
  return pool;
}
```

This turns a silent/unhandled connection-loss event into a visible log line. Note this makes connection loss *visible*, not *proactively detected* — nothing here pings Postgres on an interval; the app only finds out when an idle client errors (logged above) or a query is actually attempted against a dead pool. See "Future work" below for proactive detection.

Building the pool yourself is also the general escape hatch for pool tuning (max connections, idle/connection timeouts, SSL) that the plain connection-string form can't express:

```ts
const pool = new Pool({
  host: 'localhost',
  port: 5432,
  user: 'admin',
  password: 'admin',
  database: 'template_test',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ssl: false,
});

const db = drizzle(pool, { logger: true });
```

**Reader/writer split.** This project routes reads and writes to two separate connections/roles (`ad_write` / `ad_read`) via Drizzle's `withReplicas`:

```ts
import { withReplicas } from 'drizzle-orm/pg-core';

const writer = drizzle(writerPool, { logger: true });
const reader = drizzle(readerPool, { logger: true });

const db = withReplicas(writer, [reader]);
```

`writer` and `reader` are each independent `drizzle()` clients with their own pool (each built via `createPool`, so both get the error listener above). `withReplicas` wraps them and routes calls:

- `select()` / `selectDistinct()` / `selectDistinctOn()` / `$count()` / `query.*` (relational API) → a replica (random pick by default, or a custom `getReplica` function passed as the 3rd argument)
- `insert()` / `update()` / `delete()` / `transaction()` / `execute()` → always the primary (writer)

Repository code doesn't change — `this.db.select()` / `this.db.insert()` stay the same; routing happens transparently. `$primary`/`$replicas` are exposed directly for cases like forcing a primary read right after a write. Transactions always run on the primary — they can't span writer/reader connections.

### `provider.ts` — wiring the client into Nest's DI

The Drizzle client (`db`) is a plain object, not a class, so Nest's DI (which resolves by class constructor by default) has no natural token for it. This file creates one explicitly:

- `DB_PROVIDER` — a string token standing in for "the Drizzle client" in the DI container.
- `InjectDb()` — shorthand for `@Inject(DB_PROVIDER)`, used on constructor params: `constructor(@InjectDb() private readonly db: DB) {}`. Note that the `DB` type import only gives compile-time typing — `@InjectDb()` is what actually tells Nest which provider to hand over at runtime.
- `dbProvider` — the provider registration (`{ provide: DB_PROVIDER, useValue: db }`) consumed by `db.module.ts`. `useValue` means Nest hands out the same already-created singleton client to every consumer — no factory, no async setup, no per-request instantiation.

### `db.module.ts` — making it available app-wide

```ts
@Global()
@Module({ providers: [dbProvider], exports: [dbProvider] })
export class DbModule implements OnModuleInit { ... }
```

`@Global()` means any feature module can inject `DB_PROVIDER` via `@InjectDb()` without importing `DbModule` itself — only the root `AppModule` needs to import it once. `exports: [dbProvider]` is what makes the provider visible outside this module (`providers` alone only registers it internally).

**Startup connectivity probe.** `pg.Pool` never opens a connection eagerly — it only connects when a query actually runs (see `client.ts` above). Since `dbProvider` is `useValue: db` (no factory, no lifecycle hook), nothing would otherwise touch the DB until the first real request. `DbModule` implements `OnModuleInit` and runs `SELECT 1` against both `writerPool` and `readerPool` as soon as the module initializes, logging success/failure immediately at boot — and re-throwing on failure so Nest's bootstrap fails loudly, the same fail-fast behavior `TypeOrmModule.forRootAsync()` gives you via `dataSource.initialize()`. Without this, starting the app with Postgres down produces no error, no log, nothing, until a repository method happens to run a query.

### `schema.ts` — table & enum definitions

The single source of truth for the database shape — `drizzle-kit push`/`generate` read these exports (per the `schema` path in `drizzle.config.ts`) and diff them against the real database.

- `pgEnum(name, values)` declares a real Postgres enum type (`CREATE TYPE ... AS ENUM`), giving both DB-level and TypeScript-level enforcement. Adding a value later is a simple migration; removing one isn't directly supported by Postgres and needs a manual workaround.
- `employeeEntity` — uuid PK (`defaultRandom()`), bounded varchars, a `designationEnum`-backed `designation` column, plain uuid `projectId`/`locationId` (no `.references()` FK constraint declared yet), audit timestamps (`updatedAt` is not auto-bumped on UPDATE — that needs explicit application code or a DB trigger), and a plain `version` integer (no automatic optimistic-locking like TypeORM's `@VersionColumn()` — nothing increments or checks it unless the app does so itself).
- `projectEntity` — same patterns: uuid PK, `projectTypeEnum`-backed `type`, audit timestamps, plain `version`.

**Splitting the schema across domain folders.** `schema` in `drizzle.config.ts` accepts a glob or an array, so table definitions don't have to live in one file — e.g. `src/employee/employee.schema.ts` + `src/project/project.schema.ts`, with `schema: './src/**/*.schema.ts'` (or an explicit array) in the config. Only needed if you adopt Drizzle's relational query API (`db.query.*`) do all domain schema files need to be re-exported from one merged object passed into `drizzle(pool, { schema })` — the plain query builder (`db.select().from(...)`) doesn't require that.

## Working with the schema

`src/db/schema.ts` is the single source of truth for the database shape. Whenever you change it:

```bash
# Rapid local iteration - diffs schema.ts against the DB and applies changes directly (no migration file, no history)
npx drizzle-kit push

# Production-safe path - generates a versioned SQL migration file under ./drizzle
npx drizzle-kit generate

# Applies pending generated migrations to the database
npx drizzle-kit migrate
```

Use `push` for quick local prototyping; switch to `generate` + `migrate` once the schema stabilizes and you need tracked, reviewable migrations.

## Available npm scripts

| Script | Description |
| --- | --- |
| `npm run start` | Start the app |
| `npm run start:dev` | Start in watch mode |
| `npm run start:debug` | Start in watch mode with the debugger attached |
| `npm run start:prod` | Run the compiled build (`dist/main`) |
| `npm run build` | Compile with `nest build` |
| `npm run lint` | Lint and auto-fix `src`/`test` |
| `npm run format` | Format `src`/`test` with Prettier |
| `npm run test` | Run unit tests |
| `npm run test:watch` | Run unit tests in watch mode |
| `npm run test:cov` | Run unit tests with coverage |
| `npm run test:e2e` | Run e2e tests |

## Future work

- **DB health-check endpoint.** The app now checks connectivity once, at startup (`DbModule.onModuleInit`, see above) and logs connection loss when it happens to trigger an idle-client `'error'` event (`client.ts`'s `pool.on('error', ...)`) — but there's still no *ongoing/on-demand* check, and no way for external tooling (Docker healthcheck, k8s liveness/readiness probes, uptime monitors) to ask the running app "is your DB reachable right now?". A `GET /health` endpoint (via `@nestjs/terminus`'s custom health indicator, or a plain handler that runs `SELECT 1` against `db`) would close that gap. Deliberately not implemented yet — documenting it here for later.
- Credentials for both `drizzle.config.ts` (used by the Drizzle Kit CLI) and `src/db/client.ts` (used by the running app) are currently hardcoded for local development. These should be moved to environment variables before this goes anywhere beyond a local POC.
- Reference: [Repository Pattern in NestJS with Drizzle ORM](https://medium.com/@vimulatus/repository-pattern-in-nest-js-with-drizzle-orm-e848aa75ecae)
