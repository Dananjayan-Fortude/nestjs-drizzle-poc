import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RapidLogger } from '@brandix-ict/rapid-core';
import Employee from './dto/employee.dto';
import EmployeeCreateInput from './dto/employee-create.dto';
import EmployeeUpdateInput from './dto/employee-update.dto';
import EmployeeService from './employee.service';

/**
 * Reference REST controller demonstrating:
 *   - Path-param validation via ParseUUIDPipe
 *   - Body validation via class-validator DTOs (enforced by global ValidationPipe)
 *   - Optional query filters (@Query)
 *   - Explicit HTTP status codes (@HttpCode) on non-default responses
 *   - OpenAPI documentation (Swagger UI exposed at /api/docs in non-prod)
 *   - Correlation-ID-aware logging via RapidLogger
 */
@ApiTags('employees')
@Controller('employees')
export default class EmployeeController {
  constructor(
    private readonly _employeeService: EmployeeService,
    private readonly _logger: RapidLogger,
  ) {
    this._logger.setContext(EmployeeController.name);
  }

  @Get()
  @ApiOperation({
    summary: 'List employees, optionally filtered by projectId or locationId',
  })
  @ApiQuery({ name: 'projectId', required: false, format: 'uuid' })
  @ApiQuery({ name: 'locationId', required: false, format: 'uuid' })
  @ApiResponse({ status: HttpStatus.OK, type: [Employee] })
  findAll(
    @Query('projectId') projectId?: string,
    @Query('locationId') locationId?: string,
  ): Promise<Employee[]> {
    this._logger.debug(
      `GET /employees projectId=${projectId ?? '-'} locationId=${locationId ?? '-'}`,
    );
    if (projectId) return this._employeeService.forProject(projectId);
    if (locationId) return this._employeeService.forLocation(locationId);
    return this._employeeService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an employee by id' })
  @ApiResponse({ status: HttpStatus.OK, type: Employee })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Employee not found',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<Employee> {
    return this._employeeService.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an employee' })
  @ApiResponse({ status: HttpStatus.CREATED, type: Employee })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Body failed validation',
  })
  create(@Body() input: EmployeeCreateInput): Promise<Employee> {
    return this._employeeService.create(input);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Partially update an employee' })
  @ApiResponse({ status: HttpStatus.OK, type: Employee })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Employee not found',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: EmployeeUpdateInput,
  ): Promise<Employee> {
    return this._employeeService.update(id, input);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an employee' })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Deleted' })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Employee not found',
  })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this._employeeService.remove(id);
  }
}
