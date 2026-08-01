import { Controller, Get, Param } from '@nestjs/common';
import { EmployeeService } from './employee.service';

@Controller('employee')
export class EmployeeController {
  constructor(private readonly _employeeService: EmployeeService) {}

  @Get()
  async find() {
    try {
      return this._employeeService.find();
    } catch (error) {
      throw error;
    }
  }
}
