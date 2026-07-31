import { ApiProperty } from '@nestjs/swagger';

/**
 * Response shape for employee endpoints. Kept separate from EmployeeEntity so
 * the API contract doesn't leak DB-internal columns and so the OpenAPI schema
 * is explicit (Swagger reads @ApiProperty here).
 */
export default class Employee {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;

  @ApiProperty()
  designation: string;

  @ApiProperty({ required: false, nullable: true })
  city?: string;

  @ApiProperty({ format: 'uuid' })
  projectId: string;

  @ApiProperty({ format: 'uuid' })
  locationId: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt: Date;

  @ApiProperty({
    description: 'Optimistic-lock version; increments on every save.',
  })
  version: number;
}
