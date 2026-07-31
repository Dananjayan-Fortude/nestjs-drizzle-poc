import { Module } from '@nestjs/common';
import { ExampleOrderCreateConsumer } from './example-order/example-order-create.consumer';
import { ExampleOrderCreateController } from './example-order/example-order-create.controller';

/**
 * Demonstrates the full Kafka loop for the example-order.create event:
 *   - Producer side: ExampleOrderCreateController publishes on POST
 *   - Consumer side: ExampleOrderCreateConsumer subscribes and logs
 *
 * Service teams: drop the example-order subdirectory, add your own per-topic
 * consumers (one class each, extending TopicConsumer from
 * `@brandix-ict/brandix-utils/kafka`) plus any producer-trigger controllers.
 * `ConsumerRegistry` auto-discovers consumers via their `OnModuleInit` hook;
 * no central registration table required.
 *
 * No imports needed - `PlatformModule` is `@Global()` so `CacheService`,
 * `ProducerService`, and `ConsumerRegistry` are available app-wide.
 */
@Module({
  controllers: [ExampleOrderCreateController],
  providers: [ExampleOrderCreateConsumer],
})
export default class EventProcessorModule {}
