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
    enum/             # plain TS enums mirroring the pg enum values in schema.ts
  employee/
    employee.module.ts
    employee.controller.ts
    employee.service.ts
    repository/
      employee.repository.ts   # Drizzle queries (query-builder + raw sql examples)
```

The `DbModule` is `@Global()`, so any feature module can inject the Drizzle client with:

```ts
constructor(@InjectDb() private readonly db: DB) {}
```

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

## Notes

- Credentials for both `drizzle.config.ts` (used by the Drizzle Kit CLI) and `src/db/client.ts` (used by the running app) are currently hardcoded for local development. These should be moved to environment variables before this goes anywhere beyond a local POC.
- Reference: [Repository Pattern in NestJS with Drizzle ORM](https://medium.com/@vimulatus/repository-pattern-in-nest-js-with-drizzle-orm-e848aa75ecae)
