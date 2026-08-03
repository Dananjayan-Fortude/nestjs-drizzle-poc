import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { EmployeeService } from './employee.service';
import { EmployeeCreateDto } from './dto/employee-create.dto';
import { EmployeeUpdateDto } from './dto/employee-update.dto';

@Controller('employee')
export class EmployeeController {
  constructor(private readonly _employeeService: EmployeeService) {}

  @Get(':id')
  async find(@Param('id') id: string) {
    try {
      return this._employeeService.find(id);
    } catch (error) {
      throw error;
    }
  }

  @Post()
  async create(@Body() dto: EmployeeCreateDto) {
    try {
      return this._employeeService.create(dto);
    } catch (error) {
      throw error;
    }
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: EmployeeUpdateDto) {
    try {
      return this._employeeService.update(id, dto);
    } catch (error) {
      throw error;
    }
  }

  @Delete(':id')
  async delete(@Param('id') id: string) {
    try {
      return this._employeeService.delete(id);
    } catch (error) {
      throw error;
    }
  }
}
