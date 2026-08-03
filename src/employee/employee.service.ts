import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EmployeeRepository } from './repository/employee.repository';
import { EmployeeCreateDto } from './dto/employee-create.dto';
import { EmployeeUpdateDto } from './dto/employee-update.dto';

const logger = new Logger('EmployeeService');

@Injectable()
export class EmployeeService {
  constructor(private readonly _employeeRepository: EmployeeRepository) {}

  async find(id: string) {
    logger.log(`Finding employee with id ${id}`);
    const result = await this._employeeRepository.findByIdV2(id);
    if (!result) {
      throw new NotFoundException(`Employee with id ${id} not found`);
    }
    return result;
  }

  create(dto: EmployeeCreateDto) {
    return this._employeeRepository.create(dto).catch((error) => {
      // logger.error('Error creating employee:', error.message);
      throw error;
    });
  }

  async update(id: string, dto: EmployeeUpdateDto) {
    const employee = await this._employeeRepository.findByIdV2(id);
    if (!employee) {
      throw new NotFoundException(`Employee with id ${id} not found`);
    }
    return this._employeeRepository.update(id, dto).catch((error) => {
      // logger.error('Error updating employee:', error.message);
      throw error;
    });
  }

  async delete(id: string) {
    const employee = await this._employeeRepository.findByIdV2(id);
    if (!employee) {
      throw new NotFoundException(`Employee with id ${id} not found`);
    }
    return this._employeeRepository.delete(id).catch((error) => {
      // logger.error('Error deleting employee:', error.message);
      throw error;
    });
  }
}
