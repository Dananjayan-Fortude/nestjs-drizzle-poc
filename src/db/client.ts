import { drizzle } from 'drizzle-orm/node-postgres';


const db = drizzle('localhost:5432/template_test')

export type DB = typeof db;

export default db;