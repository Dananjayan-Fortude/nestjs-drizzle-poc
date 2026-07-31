import { integer, pgEnum, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const designationEnum = pgEnum('designation', ['Developer', 'Tester', 'Manager', 'Lead']);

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
    version: integer('version').default(1).notNull()
})