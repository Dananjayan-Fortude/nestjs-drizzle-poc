import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CacheModule } from '@brandix-ict/brandix-utils/cache';
import { KafkaModule } from '@brandix-ict/brandix-utils/kafka';
import { HttpClientModule } from '@brandix-ict/brandix-utils/http';
import { ResponseHandlerModule } from '@brandix-ict/brandix-utils/response';
import { ConcurrencyModule } from '@brandix-ict/brandix-utils/concurrency';
import { ExceptionHandlerModule } from '@brandix-ict/brandix-utils/exceptions';
import ServiceConfigModule from '../service-configuration/service-configuration/service-configuration.module';

/**
 * Wires every `@brandix-ict/brandix-utils` module and re-exports their public
 * providers app-globally.
 *
 * **Why `@Global()`**: brandix-utils's `CacheModule` and `KafkaModule` are
 * dynamic modules (configured via `forRootAsync`). NestJS doesn't dedupe
 * dynamic-module instances across feature modules, so a non-global setup
 * would force every feature module that needs `CacheService` or
 * `ConsumerRegistry` to re-call `forRootAsync` (creating duplicate
 * providers). Marking this wrapper `@Global()` and re-exporting the modules
 * lets `EventProcessorModule`, `ExampleModule`, etc. inject the services
 * directly with zero import boilerplate.
 *
 * If a service wants to scope (say) `KafkaModule` to just one feature
 * module - so producer/consumer providers aren't accessible outside the
 * event-processor layer - remove that module from this list and import
 * `KafkaModule.forRootAsync(...)` directly inside the feature module that
 * needs it. The non-global brandix-utils modules support that pattern out
 * of the box.
 */
@Global()
@Module({
  imports: [
    CacheModule.forRootAsync({
      imports: [ServiceConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'single',
        url: `redis://${config.get('database.redis.host')}:${config.get(
          'database.redis.port',
        )}`,
        options: {
          username: config.get('database.redis.username'),
          password: config.get('database.redis.password'),
          // tls: { rejectUnauthorized: false },
        },
      }),
    }),
    KafkaModule.forRootAsync({
      imports: [ServiceConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        clientId:
          config.get<string>('service.serviceName') ?? 'rapid-example-service',
        brokers: config.get<string[]>('kafka.broker.url') ?? [],
        sessionTimeout: config.get<number>('kafka.sessionTimeout'),
        retries: config.get<number>('kafka.retries'),
      }),
    }),
    HttpClientModule,
    ResponseHandlerModule,
    ConcurrencyModule,
    ExceptionHandlerModule,
  ],
  exports: [
    CacheModule,
    KafkaModule,
    HttpClientModule,
    ResponseHandlerModule,
    ConcurrencyModule,
    ExceptionHandlerModule,
  ],
})
export class PlatformModule {}
