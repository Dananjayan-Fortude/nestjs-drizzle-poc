import { PartialType } from '@nestjs/mapped-types';
import { EmployeeCreateDto } from './employee-create.dto';

export class EmployeeUpdateDto extends PartialType(EmployeeCreateDto) {}   