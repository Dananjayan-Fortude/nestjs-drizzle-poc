import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { catchError, firstValueFrom, throwError } from 'rxjs';
import configValidationSchema from './configuration.schema';

const localStage = 'local';
const localConfigFilename = '.local-config.json';

@Injectable()
export default class ConfigurationService {
  constructor(private readonly _httpService: HttpService) {}

  async fetchConfig() {
    const logger = new Logger(ConfigurationService.name);

    // Local-developer escape hatch: when STAGE=local, skip the OAuth +
    // config-server round trip entirely and read a developer-owned file
    // from the project root. This is gitignored so each dev keeps their
    // own copy with their own secrets - no shared portal creds, no
    // hardcoded tokens leaking into commits.
    if (process.env.STAGE === localStage) {
      return this._loadLocalConfig(logger);
    }

    const headers = { source: 'service' };

    const configurationUrl = `${process.env.CONFIGURATION_BASE_URL}/${process.env.SERVICE_NAME}/${process.env.STAGE}`;
    const responseRaw = this._httpService
      .get(configurationUrl, { headers })
      .pipe(
        catchError((e) => {
          if (e.response && e.response.status === 404) {
            logger.error(
              `cannot find configurations on ${configurationUrl}. make sure configurations are published under correct service name and environment`,
            );
          }
          return throwError(() => new Error(e));
        }),
      );

    logger.log(`fetching configurations from ${configurationUrl}`);
    const response = await firstValueFrom(responseRaw);
    const configData = response.data;
    await configValidationSchema.validateAsync(configData).catch((err) => {
      logger.error(err);
      throw new Error(err);
    });
    logger.log(
      `configuration data validated from ${configData.service.serviceName}|${configData.service.stage}|${configData.service.id}`,
    );

    return configData;
  }

  private async _loadLocalConfig(logger: Logger) {
    const localPath = path.resolve(process.cwd(), localConfigFilename);

    let raw: string;
    try {
      raw = await fs.readFile(localPath, 'utf8');
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') {
        logger.error(
          `STAGE=local requires ${localConfigFilename} in the project root. ` +
            `Copy local-config.example.json to ${localConfigFilename} and fill in your local values.`,
        );
      } else {
        logger.error(`failed to read ${localPath}: ${(err as Error).message}`);
      }
      throw err;
    }

    let configData: unknown;
    try {
      configData = JSON.parse(raw);
    } catch (err) {
      logger.error(
        `${localConfigFilename} is not valid JSON: ${(err as Error).message}`,
      );
      throw err;
    }

    await configValidationSchema.validateAsync(configData).catch((err) => {
      logger.error(
        `validation of ${localConfigFilename} failed: ${err.message}`,
      );
      throw new Error(err);
    });

    const typed = configData as {
      service: { serviceName: string; id: string };
    };
    logger.log(
      `loaded local configuration from ${localPath} (stage=local, service=${typed.service.serviceName}|${typed.service.id})`,
    );

    return configData;
  }
}
