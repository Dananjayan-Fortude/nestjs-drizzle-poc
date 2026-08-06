import {
  int,
  mysqlEnum,
  mysqlTable,
  timestamp,
  varchar,
} from 'drizzle-orm/mysql-core';
import { designationEnum } from './enum/designation.enum';
import { projectTypeEnum } from './enum/project-type.enum';

export const employeeEntity = mysqlTable('employee', {
  id: int('id').primaryKey().autoincrement(),
  firstName: varchar('first_name', { length: 255 }).notNull(),
  lastName: varchar('last_name', { length: 255 }).notNull(),
  designation: mysqlEnum('designation', designationEnum)
    .default('Developer')
    .notNull(),
  city: varchar('city', { length: 255 }).notNull(),
  projectId: int('project_id').references(() => projectEntity.id,{
    onDelete: 'set null',
  }),
  locationId: varchar('location_id', { length: 255 }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  version: int('version').notNull(),
});

export const projectEntity = mysqlTable('project', {
  id: int('id').primaryKey().autoincrement(),
  name: varchar('name', { length: 255 }).notNull(),
  description: varchar('description', { length: 255 }).notNull(),
  type: mysqlEnum('type', projectTypeEnum)
    .default('Internal')
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  version: int('version').notNull(),
});
