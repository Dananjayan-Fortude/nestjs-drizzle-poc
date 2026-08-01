import {
  integer,
  pgEnum,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/**
 * This file is the single source of truth for the database shape.
 * `drizzle-kit push` / `drizzle-kit generate` (see drizzle.config.ts, which
 * points its `schema` option at this file) read these exports to know what
 * tables/enums should exist in Postgres, and diff them against the current
 * database state.
 */

/**
 * `pgEnum(name, values)` declares a native Postgres enum type (a real
 * `CREATE TYPE "designation" AS ENUM (...)` under the hood, not just a
 * TypeScript union). Using it as a column type below gives:
 *   - DB-level enforcement: Postgres itself rejects any value outside the list.
 *   - Compile-time enforcement: TypeScript infers the column as the literal
 *     union 'Developer' | 'Tester' | 'Manager' | 'Lead'.
 * Adding a value later is a straightforward migration
 * (`ALTER TYPE ... ADD VALUE`); removing one is not directly supported by
 * Postgres and needs a manual workaround (new type + column swap).
 */
export const designationEnum = pgEnum('designation', [
  'Developer',
  'Tester',
  'Manager',
  'Lead',
]);
export const projectTypeEnum = pgEnum('project_type', [
  'Internal',
  'External',
  'Client',
]);

/**
 * `employee` table.
 *
 * Column notes:
 *   - `id`: server-generated UUID primary key (`defaultRandom()` ->
 *     Postgres `gen_random_uuid()`).
 *   - `firstName` / `lastName` / `city`: plain bounded varchars.
 *   - `designation`: uses the `designationEnum` pg enum above, defaults to
 *     'Developer' if not provided on insert.
 *   - `projectId` / `locationId`: plain uuid columns - these look like
 *     foreign keys (no `.references()` is declared here, so there's no
 *     DB-level FK constraint tying them to `projectEntity.id` yet).
 *   - `createdAt` / `updatedAt`: audit timestamps, both default to the
 *     insert time (`defaultNow()`); note `updatedAt` isn't auto-bumped on
 *     UPDATE by Drizzle/Postgres - that has to be set explicitly in update
 *     queries (or via a DB trigger) if you want it to actually track edits.
 *   - `version`: plain integer starting at 1. Unlike TypeORM's
 *     `@VersionColumn()`, Drizzle has no automatic optimistic-locking
 *     behavior - nothing increments this column or checks it on updates
 *     unless application code does so explicitly.
 */
export const employeeEntity = pgTable('employee', {
  id: uuid('id').primaryKey().defaultRandom(),
  firstName: varchar('first_name', { length: 100 }).notNull(),
  lastName: varchar('last_name', { length: 100 }).notNull(),
  designation: designationEnum('designation').default('Developer').notNull(),
  city: varchar('city', { length: 100 }).notNull(),
  projectId: uuid('project_id').notNull(),
  locationId: uuid('location_id').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  version: integer('version').default(1).notNull(),
});

/**
 * `project` table.
 *
 * Same shape/patterns as `employee` above: uuid PK, a pg-enum-backed `type`
 * column (`projectTypeEnum`), audit timestamps, and a plain `version`
 * integer with no automatic locking behavior. `employeeEntity.projectId`
 * conceptually points at rows here, but again with no declared FK
 * constraint linking the two tables at the database level.
 */
export const projectEntity = pgTable('project', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull(),
  description: varchar('description', { length: 255 }).notNull(),
  type: projectTypeEnum('type').default('Internal').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  version: integer('version').default(1).notNull(),
});
