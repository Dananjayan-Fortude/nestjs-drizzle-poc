import { Module } from '@nestjs/common';
import { M3ClientService } from './m3-client.service';

/**
 * Holds template-specific service wrappers. After the brandix-utils
 * migration, only `M3ClientService` lives here - the previous occupants
 * (HttpClientService, CacheService, ResponseHandlerService) all come from
 * `@brandix-ict/brandix-utils` via `PlatformModule` now.
 *
 * `M3ClientService` extends `HttpClientService` (from brandix-utils) and
 * adds M3-specific URL construction + basic-auth wiring; it stays here
 * because M3 is a single specific upstream system, not a generic utility.
 */
@Module({
  providers: [M3ClientService],
  exports: [M3ClientService],
})
export default class UtilModule {}
