import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CacheService } from '@brandix-ict/brandix-utils/cache';
import { HttpClientService } from '@brandix-ict/brandix-utils/http';
import { BrandixLogger } from '@brandix-ict/brandix-utils/logger';
import { GlobalRequestContext } from '@brandix-ict/brandix-utils/context';
import M3Api from './dto/m3-api.dto';

/**
 * Shape of an M3 REST API response.
 * M3 wraps records inside `results[0].records`; `callGet` unwraps so callers
 * just get the array of records typed as `TRecord`.
 */
interface M3Response<TRecord = Record<string, unknown>> {
  results: Array<{ records: TRecord[] }>;
}

/**
 * Specialised HTTP client for the Infor M3 REST API.
 *
 * Inherits all the goodies from `HttpClientService` (correlation, retries,
 * timeout, structured errors, opt-in caching) and adds:
 *   - M3-specific URL construction (`program/transaction;maxrecs=...;cono=...;divi=...`)
 *   - Basic auth from `datasource.m3.rest.*` config
 *   - Response unwrapping (`results[0].records`)
 *
 * Service teams that hit M3 should inject this service, not
 * `HttpClientService` directly.
 */
@Injectable()
export class M3ClientService extends HttpClientService {
  constructor(
    private _configuration: ConfigService,
    cache: CacheService,
    logger: BrandixLogger,
    context: GlobalRequestContext<string, any>,
  ) {
    super(cache, logger, context);
    logger.setContext(M3ClientService.name);
  }

  async callGet<TRecord = Record<string, unknown>>(
    m3api: M3Api,
  ): Promise<TRecord[]> {
    const m3url = this._buildUrl(m3api);
    this.logger.info(`calling m3 url ${m3url}`);

    const response = await this.get<M3Response<TRecord>>(m3url, {
      auth: this._auth(),
    });

    const records = response.results[0]?.records ?? [];
    this.logger.info(`m3 client response size ${records.length}`);
    return records;
  }

  private _buildUrl(m3api: M3Api): string {
    const baseUrl: string = this._configuration.get('datasource.m3.rest.url');
    const url = new URL(baseUrl);

    const maxRecord = `maxrecs=${m3api.maxRecord}`;
    const pathParam = `${m3api.program}/${m3api.transaction};`;
    let urlParam = `${maxRecord};metadata=true;excludempty=false;cono=${m3api.company};divi=${m3api.division}`;

    if (m3api.output && m3api.output.length !== 0) {
      urlParam = urlParam.concat(`;returncols=${m3api.output.join()}`);
    }

    if (m3api.input && m3api.input.size !== 0) {
      m3api.input.forEach((value, key) => {
        url.searchParams.append(key, value);
      });
    }

    url.pathname = url.pathname.concat(pathParam.concat(urlParam));
    return url.toString();
  }

  private _auth() {
    return {
      username:
        this._configuration.get<string>('datasource.m3.rest.username') ?? '',
      password:
        this._configuration.get<string>('datasource.m3.rest.password') ?? '',
    };
  }
}
