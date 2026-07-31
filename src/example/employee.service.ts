import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RapidLogger } from '@brandix-ict/rapid-core';
import { ExceptionFactoryService } from '@brandix-ict/brandix-utils/exceptions';
import Employee from './dto/employee.dto';
import EmployeeCreateInput from './dto/employee-create.dto';
import EmployeeUpdateInput from './dto/employee-update.dto';
import EmployeeEntity from './entity/employee.entity';

/**
 * Reference service demonstrating:
 *   - Repository injection via @InjectRepository
 *   - Standard CRUD operations (find / findOne / create / update / remove)
 *   - Filter queries via findBy
 *   - Domain error mapping through ExceptionFactoryService so unhandled
 *     paths surface as RapidDomainException (uniform response envelope)
 *   - Correlation-ID-aware logging via RapidLogger
 */
@Injectable()
export default class EmployeeService {
  constructor(
    @InjectRepository(EmployeeEntity)
    private readonly _repo: Repository<EmployeeEntity>,
    private readonly _logger: RapidLogger,
    private readonly _exceptionFactory: ExceptionFactoryService,
  ) {
    this._logger.setContext(EmployeeService.name);
  }

  /**
   * Returns all employees. Real services should paginate - this is a demo.
   * Add `take` / `skip` (or `FindOptionsOrder` + cursor) once you have real data.
   */
  async findAll(): Promise<Employee[]> {
    const rows = await this._repo.find();
    this._logger.debug(`findAll returned ${rows.length} row(s)`);
    return rows;
  }

  async findOne(id: string): Promise<Employee> {
    return this._findEntityOrThrow(id);
  }

  /**
   * Persists a new employee. ValidationPipe has already enforced the DTO
   * constraints (length / UUID format) by the time we reach here.
   */
  async create(input: EmployeeCreateInput): Promise<Employee> {
    const entity = this._repo.create(input);
    const saved = await this._repo.save(entity);
    this._logger.info(`employee created id=${saved.id}`);
    return saved;
  }

  /**
   * Partial update. We load the entity first so missing IDs return a clean
   * 404 (without the explicit find, `merge` + `save` would happily insert).
   * The @VersionColumn on the entity gives optimistic-lock semantics: a
   * concurrent update aborts with a TypeORM OptimisticLockVersionMismatchError,
   * which surfaces through the global filter as 500 by default - service
   * teams that need a 409 conflict can catch and rethrow accordingly.
   */
  async update(id: string, input: EmployeeUpdateInput): Promise<Employee> {
    const existing = await this._findEntityOrThrow(id);
    const merged = this._repo.merge(existing, input);
    const saved = await this._repo.save(merged);
    this._logger.info(`employee updated id=${id}`);
    return saved;
  }

  /**
   * Hard delete. For audit-sensitive domains, swap for `softDelete()` + a
   * `@DeleteDateColumn` on the entity.
   */
  async remove(id: string): Promise<void> {
    const result = await this._repo.delete({ id });
    if (result.affected === 0) {
      throw this._notFound(id);
    }
    this._logger.info(`employee deleted id=${id}`);
  }

  /** Filter example: rows whose projectId matches. Wired to GET /employees?projectId=... */
  forProject(projectId: string): Promise<Employee[]> {
    return this._repo.findBy({ projectId });
  }

  /** Filter example: rows whose locationId matches. Wired to GET /employees?locationId=... */
  forLocation(locationId: string): Promise<Employee[]> {
    return this._repo.findBy({ locationId });
  }

  private async _findEntityOrThrow(id: string): Promise<EmployeeEntity> {
    const entity = await this._repo.findOne({ where: { id } });
    if (!entity) {
      throw this._notFound(id);
    }
    return entity;
  }

  private _notFound(id: string) {
    // ExceptionFactoryService wraps any HttpException into a RapidDomainException
    // so the RapidDomainExceptionFilter renders the response uniformly.
    return this._exceptionFactory.createErrorFromException(
      new NotFoundException(`No employee found for id ${id}`),
      'Employee not found',
    );
  }
}
