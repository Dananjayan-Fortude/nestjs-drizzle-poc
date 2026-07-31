import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RapidLogger } from '@brandix-ict/rapid-core';
import { ExampleService } from './example.service';

/**
 * Reference controller demonstrating an HTTP-client call delegated to a
 * service. Pair with [employee.controller.ts](./employee.controller.ts) for
 * the REST CRUD reference.
 */
@ApiTags('example')
@Controller('example')
export class ExampleController {
  constructor(
    private readonly _exampleService: ExampleService,
    private readonly _logger: RapidLogger,
  ) {
    this._logger.setContext(ExampleController.name);
  }

  @Get()
  @ApiOperation({
    summary: 'Fetch mock data from an external HTTP endpoint',
    description:
      'Demonstrates HttpClientService usage with Redis-backed response cache. Correlation IDs propagate to the upstream automatically.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Upstream response (shape varies)',
  })
  exampleGet(): Promise<unknown> {
    this._logger.debug('GET /example');
    return this._exampleService.getMockData();
  }
}
