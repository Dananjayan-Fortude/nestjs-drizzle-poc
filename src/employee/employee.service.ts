import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EmployeeRepository } from './repository/employee.repository';

const logger = new Logger('EmployeeService');

@Injectable()
export class EmployeeService {
  constructor(private readonly _employeeRepository: EmployeeRepository) {}

  async find() {
    logger.log('Finding employee with id 932f7334-9e37-4536-bd9a-a407fa2a78e1');
    const id = '932f7334-9e37-4536-bd9a-a407fa2a78e1';
    const employee = await this._employeeRepository.findByIdV2(id);
    if (!employee) {
      throw new NotFoundException(`Employee with id ${id} not found`);
    }
    return employee;
  }
}
