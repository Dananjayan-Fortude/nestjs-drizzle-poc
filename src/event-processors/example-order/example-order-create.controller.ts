import { randomUUID } from 'crypto';
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CORE_CONSTANTS,
  GlobalRequestContext,
  RapidLogger,
} from '@brandix-ict/rapid-core';
import { ProducerService } from '@brandix-ict/brandix-utils/kafka';
import {
  EXAMPLE_ORDER_CREATE_EVENT_TYPE,
  EXAMPLE_ORDER_CREATE_TOPIC,
} from './example-order-create.constants';
import {
  CreateExampleOrderInput,
  ExampleOrderCreateEvent,
} from './example-order-create.dto';

/**
 * Reference controller that publishes a Kafka event to
 * `aws.rapid.appevents.example-order.create.1`.
 *
 * Demo flow:
 *   1. `POST /example-order/create` with a JSON body
 *   2. Body is validated by ValidationPipe (via the CreateExampleOrderInput DTO)
 *   3. Controller builds an ExampleOrderCreateEvent (adds id + occurredAt)
 *   4. ProducerService publishes the event to Kafka with correlation header
 *   5. ExampleOrderCreateConsumer picks up the message, validates, logs it
 *
 * Use this to debug the consumer loop end-to-end: hit the endpoint, watch
 * the logs, confirm the offset commits.
 */
@ApiTags('example-order')
@Controller('example-order')
export class ExampleOrderCreateController {
  constructor(
    private readonly _producer: ProducerService,
    private readonly _logger: RapidLogger,
    private readonly _context: GlobalRequestContext<string, unknown>,
  ) {
    this._logger.setContext(ExampleOrderCreateController.name);
  }

  @Post('create')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Publish an example-order.create event to Kafka',
    description:
      'Wraps the request body in an ExampleOrderCreateEvent and produces it to ' +
      'aws.rapid.appevents.example-order.create.1. The consumer in this same service ' +
      'will pick it up and log it - useful for debugging the producer/consumer wiring.',
  })
  @ApiResponse({
    status: HttpStatus.ACCEPTED,
    description:
      'Event accepted and published. Body returns the generated event id.',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Request body failed validation.',
  })
  async create(
    @Body() input: CreateExampleOrderInput,
  ): Promise<{ eventId: string; topic: string; status: 'published' }> {
    const event: ExampleOrderCreateEvent = {
      id: randomUUID(),
      occurredAt: new Date().toISOString(),
      ...input,
    };

    // Propagate correlation across the broker so logs on the consumer side
    // can be stitched back to the originating HTTP request.
    const correlationId =
      (this._context.get(CORE_CONSTANTS.CORRELATION_ID) as
        | string
        | undefined) ?? '';

    await this._producer.produce(EXAMPLE_ORDER_CREATE_TOPIC, [
      {
        key: event.id,
        value: JSON.stringify(event),
        headers: {
          'x-event-type': EXAMPLE_ORDER_CREATE_EVENT_TYPE,
          'x-event-id': event.id,
          'x-correlation-id': correlationId,
        },
      },
    ]);

    this._logger.info(
      `published example-order.create event id=${event.id} correlation=${correlationId}`,
    );
    return {
      eventId: event.id,
      topic: EXAMPLE_ORDER_CREATE_TOPIC,
      status: 'published',
    };
  }
}
