import { PartialType } from '@nestjs/swagger';
import EmployeeCreateInput from './employee-create.dto';

/**
 * Update-input DTO derived from the create DTO. `PartialType` marks every
 * field optional and forwards both the @ApiProperty metadata and the
 * class-validator decorators, so partial PATCH bodies validate correctly
 * without rewriting any rules.
 */
export default class EmployeeUpdateInput extends PartialType(
  EmployeeCreateInput,
) {}
