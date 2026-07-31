import { Injectable, UnauthorizedException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RapidLogger } from '@brandix-ict/rapid-core';
import { CacheService } from '@brandix-ict/brandix-utils/cache';
import {
  ConsumerRegistry,
  TopicConsumer,
  type MessageContext,
} from '@brandix-ict/brandix-utils/kafka';
import {
  EXAMPLE_ORDER_CREATE_GROUP_ID,
  EXAMPLE_ORDER_CREATE_TOPIC,
} from './example-order-create.constants';
import { ExampleOrderCreateEvent } from './example-order-create.dto';
import { sleep } from '@brandix-ict/rapid-core/dist/core/util';
import { BrandixLogger } from '@brandix-ict/brandix-utils/logger';
/**
 * Reference consumer for `aws.rapid.appevents.example-order.create.1`.
 *
 * Demonstrates the per-topic-consumer pattern end-to-end:
 *   - Constants imported so producer and consumer cannot drift on the topic name
 *   - Typed generic `TopicConsumer<ExampleOrderCreateEvent>` so `handle()`
 *     receives the validated payload type-safe
 *   - `validate()` re-uses the class-validator decorators already on the DTO
 *     (the same DTO the producer side validates against) - no duplicate rules
 *   - `handle()` checks an idempotency marker in cache, logs the event, then
 *     records the marker so duplicate redeliveries are skipped on subsequent
 *     handle() calls
 *   - DLQ stays OFF (`dlqEnabled = false`, the project-wide default), so a
 *     poison-pill blocks the queue and forces manual intervention
 */
@Injectable()
export class ExampleOrderCreateConsumer extends TopicConsumer<ExampleOrderCreateEvent> {
  readonly topic = EXAMPLE_ORDER_CREATE_TOPIC;

  readonly groupId = EXAMPLE_ORDER_CREATE_GROUP_ID;

  readonly dlqEnabled = true; // default is false, but explicit here for clarity

  /**
   * Idempotency marker TTL. Should be >= the kafka topic's retention period
   * (so a re-delivery from offset 0 still hits the marker) and <= a realistic
   * re-delivery window (otherwise markers pile up in Redis forever). 7 days
   * is a reasonable template default; tune per topic.
   */
  private static readonly IDEMPOTENCY_TTL_SECONDS = 7 * 24 * 60 * 60;

  constructor(
    registry: ConsumerRegistry,
    private readonly _cache: CacheService,
    private readonly _logger: BrandixLogger,
  ) {
    super(registry);
    this._logger.setContext(ExampleOrderCreateConsumer.name);
  }

  /**
   * Coerces the raw payload into the typed event class and runs the same
   * class-validator rules the producer's DTO enforces. Throws on invalid
   * input - the registry treats the throw as a handler failure, so the
   * consumer crashes and the offset is NOT committed (the message replays
   * on reconnect). If DLQ were enabled, the message would be forwarded to
   * `<topic>.dlq` after `dlqMaxAttempts` failures.
   */
  async validate(raw: unknown): Promise<ExampleOrderCreateEvent> {
    const dto = plainToInstance(ExampleOrderCreateEvent, raw);
    const errors = await validate(dto);
    if (errors.length > 0) {
      const reasons = errors
        .flatMap((e) => Object.values(e.constraints ?? {}))
        .join('; ');
      throw new Error(`invalid example-order.create payload: ${reasons}`);
    }
    return dto;
  }

  async handle(
    payload: ExampleOrderCreateEvent,
    ctx: MessageContext,
  ): Promise<void> {
    const correlationId = ctx.headers['x-correlation-id'] ?? 'none';
    const idempotencyKey = `processed:example-order:create:${payload.id}`;

    // Kafka delivery is at-least-once: a crash between the side effect and
    // the offset commit causes the same message to replay. The marker below
    // lets us skip duplicate DELIVERIES of an already-processed event id.
    //
    // CAVEAT: this alone does not make the business logic itself idempotent.
    // If the process crashes mid-handle (after a side effect but before the
    // marker is set), the replay will re-run the side effect. Make the side
    // effect idempotent on its own where it matters (e.g. INSERT ... ON
    // CONFLICT, transactional outbox).
    if (await this._cache.has(idempotencyKey)) {
      this._logger.info(
        `skipping duplicate example-order.create event id=${payload.id} (already processed) correlation=${correlationId}`,
      );
      return;
    }

    this._logger.info(
      `consumed example-order.create event id=${payload.id} name=${payload.name} amount=${payload.amount} correlation=${correlationId} partition=${ctx.partition} offset=${ctx.offset} attempt=${ctx.attempt}`,
    );

    await sleep(1000*ctx.attempt); // simulate a slow side effect (e.g. DB write, downstream call)

    if (ctx.attempt != 3) {
      throw new UnauthorizedException(
        'simulated crash to demonstrate replay and idempotency marker - check ' +
          'the logs, confirm the offset commits.',
      );
    }
    // Business logic goes here in a real service. Throwing crashes the
    // consumer and replays the message (or forwards to DLQ when
    // dlqEnabled = true) - the marker below is NOT set on throw.

    // Record successful processing. Setting this only after the work above
    // means a mid-handle crash leaves the marker absent, so the replay
    // re-processes correctly.
    await this._cache.set(
      idempotencyKey,
      true,
      ExampleOrderCreateConsumer.IDEMPOTENCY_TTL_SECONDS,
    );
  }
}
