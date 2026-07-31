import { drizzle } from 'drizzle-orm/node-postgres';

const db = drizzle('postgresql://admin:admin@localhost:5432/template_test',{
    logger: true
})

export type DB = typeof db;

export default db;