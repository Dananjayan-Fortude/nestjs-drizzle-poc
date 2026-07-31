import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import {
  CoreModule,
  CorrelationMiddleware,
  GlobalHttpExceptionFilter,
  HttpRequestTimeoutInterceptor,
} from '@brandix-ict/rapid-core';
import ServiceConfigModule from './service-configuration/service-configuration/service-configuration.module';
import UtilModule from './util/util.module';
import { ExampleModule } from './example/example.module';
import EventProcessorModule from './event-processors/event-processor.module';
import { PlatformModule } from './platform/platform.module';

@Module({
  imports: [
    CoreModule.forRoot({ timeout: 300000, correlationPrefix: 'BMTRN' }),
    ServiceConfigModule.forRoot(),
    LoggerModule.forRootAsync({
      imports: [ServiceConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: config.get('logger.pinoHttp'),
      }),
    }),
    TypeOrmModule.forRootAsync({
      imports: [ServiceConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get('database.pg.hostname'),
        port: config.get('database.pg.port'),
        username: config.get('database.pg.username'),
        password: config.get('database.pg.password'),
        database: config.get('database.pg.database'),
        entities: ['dist/**/*.entity{.ts,.js}'],
        synchronize: config.get('database.pg.synchronize'),
      }),
    }),
    ScheduleModule.forRoot(),
    // PlatformModule wires every @brandix-ict/brandix-utils module and re-exports
    // their providers app-globally - keeps feature modules free of dynamic
    // module re-imports. See src/platform/platform.module.ts for details.
    PlatformModule,
    UtilModule,
    ExampleModule,
    EventProcessorModule,
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: HttpRequestTimeoutInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalHttpExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationMiddleware).exclude('/health').forRoutes('*path');
  }
}
