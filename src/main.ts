import 'newrelic';
import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ShutdownSequencer } from '@brandix-ict/rapid-core';
import { Server } from 'http';
import {
  RapidDomainExceptionFilter,
  RapidGlobalExceptionFilter,
} from '@brandix-ict/brandix-utils/exceptions';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // whitelist: strips unknown properties from request bodies (defense in depth).
  // transform: coerces primitive types (e.g. "5" -> 5 for @IsNumber) and
  // instantiates DTO classes so class-validator runs on the actual class.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Domain filter runs first; the catch-all filter covers everything else.
  app.useGlobalFilters(
    new RapidDomainExceptionFilter(),
    new RapidGlobalExceptionFilter(),
  );

  const config = app.get(ConfigService);
  const stage = config.get<string>('service.stage');
  const serviceName =
    config.get<string>('service.serviceName') ?? 'rapid-service';

  // Swagger UI in non-prod environments only. Visit /api/docs.
  if (stage !== 'prod') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle(serviceName)
      .setDescription(`OpenAPI documentation for ${serviceName}`)
      .setVersion('1.0')
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const logger = new Logger();
  const port = config.get('service.port');

  const server: Server = await app.listen(port, () => {
    logger.log(`server started on port ${port} (stage=${stage})`);
  });
  // rapid-core 3.x: ShutdownSequencer is provided by CoreModule and resolved via DI.
  await app.get(ShutdownSequencer).initiate(app, server);
}

bootstrap();
