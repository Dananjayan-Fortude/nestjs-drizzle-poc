import { Injectable } from '@nestjs/common';
import { RapidLogger } from '@brandix-ict/rapid-core';
import { HttpClientService } from '@brandix-ict/brandix-utils/http';
import { ExceptionFactoryService } from '@brandix-ict/brandix-utils/exceptions';

/**
 * Reference service demonstrating an external HTTP call via the shared
 * HttpClientService. Correlation IDs are propagated to the upstream request
 * automatically (rapid-core's HttpClient adds the `x-correlationId` header).
 */
@Injectable()
export class ExampleService {
  private static readonly MOCK_URL =
    'https://66596babde346625136c4b5b.mockapi.io/Employee';

  /** Response cache TTL in seconds. The HttpClientService uses Redis as the cache backend. */
  private static readonly CACHE_TTL_SECONDS = 10;

  constructor(
    private readonly _httpClient: HttpClientService,
    private readonly _logger: RapidLogger,
    private readonly _exceptionFactory: ExceptionFactoryService,
  ) {
    this._logger.setContext(ExampleService.name);
  }

  /**
   * Fetches mock employee data from an external endpoint, caching the response
   * in Redis for `CACHE_TTL_SECONDS`. Subsequent calls within that window
   * skip the upstream request.
   *
   * Upstream failures are wrapped in a RapidDomainException so the response
   * envelope stays consistent with the rest of the API.
   */
  async getMockData(): Promise<unknown> {
    this._logger.debug(`fetching ${ExampleService.MOCK_URL}`);
    try {
      return await this._httpClient.get<unknown>(ExampleService.MOCK_URL, {
        cache: { ttlSeconds: ExampleService.CACHE_TTL_SECONDS },
      });
    } catch (error) {
      this._logger.error(
        error as Error,
        `mock-data fetch failed: ${ExampleService.MOCK_URL}`,
      );
      throw this._exceptionFactory.createErrorFromException(
        error instanceof Error ? error : new Error(String(error)),
        'Upstream call failed while fetching mock data',
      );
    }
  }
}
