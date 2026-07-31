import { defineConfig } from 'drizzle-kit';


export default defineConfig({
    out: './drizzle',
    schema: ['./src/db/schema.ts'],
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