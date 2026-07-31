import { ApiProperty } from '@nestjs/swagger';
import {
  IsISO8601,
  IsNumber,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/**
 * Input shape for `POST /example-order/create`. The controller wraps this
 * into an [ExampleOrderCreateEvent] (adding id + occurredAt) before
 * publishing to Kafka.
 */
export class CreateExampleOrderInput {
  @ApiProperty({ minLength: 1, maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  description: string;

  @ApiProperty({ minimum: 0 })
  @IsNumber()
  @Min(0)
  amount: number;
}

/**
 * Event payload on the wire: this is what's serialised into the Kafka
 * message value and what the consumer's `validate()` enforces. Same shape on
 * both sides of the broker.
 */
export class ExampleOrderCreateEvent extends CreateExampleOrderInput {
  @ApiProperty({
    format: 'uuid',
    description: 'Event ID, server-generated. Use as the idempotency key.',
  })
  @IsUUID()
  id: string;

  @ApiProperty({
    format: 'date-time',
    description: 'ISO-8601 timestamp; when the event was emitted.',
  })
  @IsISO8601()
  occurredAt: string;
}
