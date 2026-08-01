import { Global, Module } from '@nestjs/common';
import { dbProvider } from './provider';

/**
 * Registers the Drizzle client (`dbProvider`, see provider.ts) as a NestJS
 * provider and makes it available app-wide.
 *
 * `@Global()` means any other module can inject `DB_PROVIDER` via
 * `@InjectDb()` without importing `DbModule` directly - only the root
 * `AppModule` needs to import `DbModule` once (see app.module.ts). Without
 * `@Global()`, every feature module that wants DB access (EmployeeModule,
 * etc.) would have to import `DbModule` itself.
 *
 * `exports: [dbProvider]` is what actually makes the provider visible
 * outside this module - `providers` alone only registers it for use inside
 * `DbModule`.
 */
@Global()
@Module({
  providers: [dbProvider],
  exports: [dbProvider],
})
export class DbModule {}
