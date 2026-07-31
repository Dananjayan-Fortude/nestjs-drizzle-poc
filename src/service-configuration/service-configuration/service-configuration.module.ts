import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import ConfigurationService from './configuration.service';

@Module({})
export default class ServiceConfigModule {
  static async loadConfigs(configurationsService: ConfigurationService) {
    const config = await configurationsService.fetchConfig();
    return config;
  }

  static forRoot(): DynamicModule {
    return {
      module: ConfigModule,
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            async () => {
              const configService = new ConfigurationService(new HttpService());
              const configs = ServiceConfigModule.loadConfigs(configService);
              return configs;
            },
          ],
        }),
      ],
    };
  }
}
