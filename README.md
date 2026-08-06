# nestjs-drizzle-poc

A small NestJS proof-of-concept for wiring up [Drizzle ORM](https://orm.drizzle.team) with **both PostgreSQL and MySQL side by side**, without any third-party NestJS-Drizzle wrapper package — just the official `drizzle-orm` / `drizzle-kit` packages plumbed in by hand through custom providers, one per database engine.

## Tech stack

- [NestJS](https://nestjs.com) 11
- [Drizzle ORM](https://orm.drizzle.team) (`drizzle-orm`) + [Drizzle Kit](https://orm.drizzle.team/docs/kit-overview) (`drizzle-kit`) for schema, queries, and migrations
- PostgreSQL via `node-postgres` (`pg`)
- MySQL via `mysql2` (`mysql2/promise`)

## Prerequisites

- Node.js
- A running PostgreSQL instance
- A running MySQL instance

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Make sure both databases are reachable with the credentials currently hardcoded in the client files (see "Future work" below):
   - Postgres: `ad_write` / `ad_write` (writer) and `ad_read` / `ad_read` (reader) @ `localhost:5432/template_test` — see `src/db/pg/client.ts` and `drizzle.config.ts`.
   - MySQL: `mysql-ad-write` / `mysql-ad-write` (writer) and `mysql-ad-read` / `mysql-ad-read` (reader) @ `localhost:3306/test` — see `src/db/mysql/client.ts` and `drizzle.mysql.config.ts`.

   Update the relevant files if your local setup differs.
3. Push both schemas to their databases:
   ```bash
   npm run db:push:pg
   npm run db:push:mysql
   ```

## Project structure

```
src/
  db/
    connection-probe.strategy.ts   # shared ConnectionProbeStrategy interface (see below)
    db.module.ts                   # global module exposing both DB providers app-wide
    pg/
      schema.ts                            # employee/project tables + native pg enums
      client.ts                            # Drizzle client (Postgres, writer/reader pools)
      provider.ts                          # DB_PROVIDER token + @InjectDb() for the pg client
      pg-connection-probe.strategy.ts      # Postgres ConnectionProbeStrategy
    mysql/
      schema.ts                            # employee/project tables (mysql dialect)
      enum/
        designation.enum.ts                # plain `as const` value arrays (see "Enums" below)
        project-type.enum.ts
      client.ts                            # Drizzle client (MySQL, writer/reader pools)
      provider.ts                          # DB_PROVIDER token + @InjectDb() for the mysql client
      mysql-connection-probe.strategy.ts   # MySQL ConnectionProbeStrategy
  employee/
    employee.module.ts
    employee.controller.ts
    employee.service.ts
    dto/
      employee-create.dto.ts
      employee-update.dto.ts
    repository/
      employee.repository.ts   # Drizzle queries against Postgres (query-builder, raw sql, joins)
```

Only the Postgres side is currently wired into the `employee` feature module; the MySQL client/schema/provider exist as a parallel, independently-bootable example (see "Future work").

## Database layer (`src/db`)

Postgres and MySQL each get their own folder (`pg/`, `mysql/`) with the same three files — `client.ts`, `provider.ts`, `schema.ts` — following an identical pattern. The differences between the two are called out below; anything not called out works the same way in both.

### `client.ts` — creating the Drizzle client

Calling `drizzle()` with a plain connection string doesn't talk to the database directly — it creates the underlying pool for you internally using default pool settings, and never hands the pool instance back to you. That's a problem for error visibility: pool implementations report connection loss on the pool/connection object itself, independent of any in-flight query, and with no reference to that object there's nowhere to attach a listener. Left unhandled, that can silently vanish or (depending on the driver) crash the process with no clear signal that the DB went away.

Because of that, both `pg/client.ts` and `mysql/client.ts` build each pool manually instead of passing a bare string to `drizzle()`, so a reference is available to attach listeners to:

```ts
// pg/client.ts
const pool = new Pool({ host, port, user, password, database, /* ...pool tuning */ });
pool.on('error', (err) => {
  logger.error(`[${label}] pg pool error: ${err.message}`, err.stack);
});
```

**The two drivers report connection errors differently, though.** `pg.Pool` emits `'error'` on the pool itself when an idle client dies, so listening on the pool is enough. `mysql2`'s `Pool` never emits `'error'` on the pool — only on the individual pooled `Connection` objects, and only the `'connection'` event tells you when a new one is created. So `mysql/client.ts` attaches the error listener per-connection, inside the `'connection'` handler:

```ts
// mysql/client.ts
pool.on('connection', (connection) => {
  logger.log(`[${label}] mysql pool connected`);
  connection.on('error', (err) => {
    logger.error(`[${label}] mysql connection error: ${err.message}`, err.stack);
  });
});
```

Either way, this makes connection loss *visible* (a log line), not *proactively detected* — nothing pings the database on an interval; the app only finds out when an idle connection errors or a query is attempted against a dead pool. See "Future work" for proactive/on-demand detection.

**Reader/writer split.** Both engines route reads and writes to two separate connections/roles via Drizzle's `withReplicas`:

```ts
const writer = drizzle(writerPool, { logger: true });
const reader = drizzle(readerPool, { logger: true });

const db = withReplicas(writer, [reader]);
```

`writer` and `reader` are each independent `drizzle()` clients with their own pool. `withReplicas` wraps them and routes calls:

- `select()` / `selectDistinct()` / `selectDistinctOn()` / `$count()` / `query.*` (relational API) → a replica (random pick by default, or a custom `getReplica` function passed as the 3rd argument)
- `insert()` / `update()` / `delete()` / `transaction()` / `execute()` → always the primary (writer)

Repository code doesn't change — `this.db.select()` / `this.db.insert()` stay the same; routing happens transparently. `$primary`/`$replicas` are exposed directly for cases like forcing a primary read right after a write. Transactions always run on the primary — they can't span writer/reader connections.

### `provider.ts` — wiring each client into Nest's DI

Neither Drizzle client (`db`) is a class, so Nest's DI (which resolves by class constructor by default) has no natural token for either. `pg/provider.ts` and `mysql/provider.ts` each create one explicitly:

- `DB_PROVIDER` — a string token standing in for "this engine's Drizzle client" in the DI container. **Note:** both files export a constant with this same name (and both export a same-named `InjectDb()`) — that's fine as long as you only ever import one of them into a given file. If a repository/service ever needs to inject both the Postgres and MySQL clients in the same class, alias the imports: `import { InjectDb as InjectPgDb } from '../db/pg/provider'` and `import { InjectDb as InjectMysqlDb } from '../db/mysql/provider'`.
- `InjectDb()` — shorthand for `@Inject(DB_PROVIDER)`, used on constructor params: `constructor(@InjectDb() private readonly db: DB) {}`. The `DB` type import only gives compile-time typing — `@InjectDb()` is what actually tells Nest which provider to hand over at runtime.
- `dbProvider` / `mysqlDbProvider` — the provider registrations (`{ provide: DB_PROVIDER, useValue: db }`) consumed by `db.module.ts`. `useValue` means Nest hands out the same already-created singleton client to every consumer — no factory, no async setup, no per-request instantiation.

### `db.module.ts` — making both clients available app-wide

```ts
@Global()
@Module({
  providers: [dbProvider, mysqlDbProvider],
  exports: [dbProvider, mysqlDbProvider],
})
export class DbModule implements OnModuleInit { ... }
```

`@Global()` means any feature module can inject either `DB_PROVIDER` via the matching `@InjectDb()` without importing `DbModule` itself — only the root `AppModule` needs to import it once. `exports: [...]` is what makes both providers visible outside this module (`providers` alone only registers them internally).

**Startup connectivity probe, via a strategy per database engine.** Neither `pg.Pool` nor `mysql2`'s `Pool` opens a connection eagerly — they only connect when a query actually runs. Since both providers are `useValue: db` (no factory, no lifecycle hook), nothing would otherwise touch either database until the first real request. `DbModule` implements `OnModuleInit` and runs `SELECT 1` against all four pools (pg writer/reader, mysql writer/reader) as soon as the module initializes, retrying up to 10 times 3 seconds apart (matching `TypeOrmModule`'s default `retryAttempts`/`retryDelay`), logging success/failure immediately at boot, and re-throwing on exhaustion so Nest's bootstrap fails loudly. Without this, starting the app with a database down produces no error, no log, nothing, until a repository method happens to run a query against it.

The probe itself (`_probe()`) doesn't know or care which engine it's checking — it depends only on a small `ConnectionProbeStrategy` interface (`src/db/connection-probe.strategy.ts`):

```ts
export interface ConnectionProbeStrategy {
  readonly label: string;
  query(sql: string): Promise<unknown>;
}
```

`PgConnectionProbeStrategy` (`pg/pg-connection-probe.strategy.ts`) and `MySqlConnectionProbeStrategy` (`mysql/mysql-connection-probe.strategy.ts`) each wrap one pool and implement this interface. `onModuleInit` builds one strategy instance per connection and maps them through `_probe()`:

```ts
const strategies: ConnectionProbeStrategy[] = [
  new PgConnectionProbeStrategy(pgWriterPool, 'pg-writer'),
  new PgConnectionProbeStrategy(pgReaderPool, 'pg-reader'),
  new MySqlConnectionProbeStrategy(mysqlWriterPool, 'mysql-writer'),
  new MySqlConnectionProbeStrategy(mysqlReaderPool, 'mysql-reader'),
];
await Promise.all(strategies.map((strategy) => this._probe(strategy)));
```

This exists for a concrete reason, not just tidiness: `pg`'s `Pool.query` and `mysql2/promise`'s `Pool.query` are both overloaded with several call signatures each, and TypeScript can't synthesize a single callable signature for a union of two differently-shaped overloaded methods. Typing `_probe`'s parameter as `pool: PgPool | MySqlPool` and calling `pool.query(...)` fails to compile with *"This expression is not callable. Each member of the union type ... has signatures, but none of those signatures are compatible with each other."* Wrapping each pool in its own strategy means `.query()` is only ever invoked against one concrete type at a time, so that union never has to form. It also means adding a third database engine later is just one more strategy class — `_probe()` and `onModuleInit()`'s shape don't change.

### `schema.ts` — table & enum definitions

Each engine's `schema.ts` is the single source of truth for that database's shape — `drizzle-kit push`/`generate` read these exports and diff them against the real database (see "Working with the schema" below for how the two engines are targeted separately).

Both schemas define the same two tables with the same shape:

- `employeeEntity` — primary key (`uuid`/`defaultRandom()` on Postgres, `int`/`autoincrement()` on MySQL), bounded strings, an enum-backed `designation` column, a **nullable** `projectId` foreign key into `projectEntity.id` (`onDelete: 'set null'` — an employee can exist without a project), a non-null `locationId`, audit timestamps (`updatedAt` is not auto-bumped on UPDATE by either engine — that needs explicit application code or a DB trigger), and a plain `version` integer (no automatic optimistic-locking like TypeORM's `@VersionColumn()` — nothing increments or checks it unless the app does so itself).
- `projectEntity` — same patterns: primary key, an enum-backed `type` column, audit timestamps, plain `version`.

**Enum handling differs meaningfully between the two engines:**

- **Postgres** (`pg/schema.ts`): `pgEnum(name, values)` declares a real, standalone Postgres type (`CREATE TYPE "designation" AS ENUM (...)`) that's a genuine database object, reused as a factory across columns: `designationEnum('designation')`. Gives both DB-level and TypeScript-level enforcement.
- **MySQL** (`mysql/schema.ts` + `mysql/enum/*.ts`): MySQL's `ENUM` is always inlined into the column definition — there's no standalone, shared enum type at the database level the way Postgres has. Drizzle's `mysqlEnum(name, values)` reflects that: it returns the column builder directly (already bound to that column name), not a reusable factory. So the single source of truth here is a plain `as const` values array (`mysql/enum/designation.enum.ts`, `project-type.enum.ts`), passed straight into `mysqlEnum` wherever the column is defined:
  ```ts
  export const designationEnum = ['Developer', 'Tester', 'Manager', 'Lead'] as const;
  // ...
  designation: mysqlEnum('designation', designationEnum).default('Developer').notNull(),
  ```

**Splitting the schema across domain folders.** `schema` in a `drizzle.config.ts` accepts a glob or an array, so table definitions don't have to live in one file per engine. Only needed if you adopt Drizzle's relational query API (`db.query.*`) do all domain schema files need to be re-exported from one merged object passed into `drizzle(pool, { schema })` — the plain query builder (`db.select().from(...)`) doesn't require that.

## Employee module (`src/employee`)

Full CRUD over the `employee` table, wired against the **Postgres** client only:

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/employee/:id` | Fetches one employee via a raw `sql` query (`EmployeeRepository.findByIdV2`); 404s via `NotFoundException` if not found. |
| `POST` | `/employee` | Creates an employee from `EmployeeCreateDto`. |
| `PATCH` | `/employee/:id` | Partial update via `EmployeeUpdateDto` (`PartialType(EmployeeCreateDto)`); checks existence first. |
| `DELETE` | `/employee/:id` | Checks existence first, then deletes. |

`EmployeeRepository` also has `findById` (query-builder style, `db.select().from(employeeEntity).where(eq(...))`) and `findByIdWithProject` (a `leftJoin` against `projectEntity` — `leftJoin`, not `innerJoin`, because `projectId` is nullable and an employee with no project must still come back, just with `project: null`), as parallel examples of the query-builder API, the raw `sql` tagged-template API, and joins.

`EmployeeCreateDto.designation` is typed as `(typeof designationEnum.enumValues)[number]` rather than `typeof designationEnum` — the latter would type the field as the `pgEnum` builder object itself rather than the string-literal union (`'Developer' | 'Tester' | 'Manager' | 'Lead'`) the column actually expects.

## Working with the schema

Since this project spans two dialects, drizzle-kit needs a config file per engine — a single `dialect` config file can't describe both. `drizzle.config.ts` (Postgres, and still the implicit default when no `--config` is passed) and `drizzle.mysql.config.ts` (MySQL) are invoked explicitly via `--config=`; `drizzle.pg.config.ts` is a thin re-export of `drizzle.config.ts` so both dialects have a symmetrically-named way to target them. Each has its own `out` folder (`./drizzle` for Postgres, `./drizzle/mysql` for MySQL) so migration history/snapshots don't mix.

```bash
# Rapid local iteration - diffs schema.ts against the DB and applies changes directly (no migration file, no history)
npm run db:push:pg
npm run db:push:mysql

# Production-safe path - generates a versioned SQL migration file
npm run db:generate:pg
npm run db:generate:mysql

# Applies pending generated migrations to the database
npm run db:migrate:pg
npm run db:migrate:mysql
```

Use `push` for quick local prototyping; switch to `generate` + `migrate` once a schema stabilizes and you need tracked, reviewable migrations.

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
| `npm run db:push:pg` / `db:generate:pg` / `db:migrate:pg` | drizzle-kit against Postgres (`drizzle.config.ts`) |
| `npm run db:push:mysql` / `db:generate:mysql` / `db:migrate:mysql` | drizzle-kit against MySQL (`drizzle.mysql.config.ts`) |

## Future work

- **DB health-check endpoint.** The app checks connectivity once, at startup (`DbModule.onModuleInit`, see above), and logs connection loss when it happens to surface (an idle Postgres client's `'error'` event, or a MySQL connection's `'error'` event via the `'connection'` listener) — but there's still no *ongoing/on-demand* check, and no way for external tooling (Docker healthcheck, k8s liveness/readiness probes, uptime monitors) to ask the running app "are your DBs reachable right now?". A `GET /health` endpoint (via `@nestjs/terminus`'s custom health indicators, or a plain handler that runs `SELECT 1` against both clients) would close that gap. Deliberately not implemented yet — documenting it here for later.
- Credentials for the drizzle-kit config files (`drizzle.config.ts`, `drizzle.mysql.config.ts`) and the running app's clients (`src/db/pg/client.ts`, `src/db/mysql/client.ts`) are currently hardcoded for local development. These should be moved to environment variables before this goes anywhere beyond a local POC.
- Reference: [Repository Pattern in NestJS with Drizzle ORM](https://medium.com/@vimulatus/repository-pattern-in-nest-js-with-drizzle-orm-e848aa75ecae)
