import { Injectable, Logger } from '@nestjs/common';
import { InjectPgDb } from '../../db/postgres/provider';
import type { DB as pgDB } from '../../db/postgres/client';
import { employeeEntity, projectEntity } from '../../db/postgres/schema';
import { DB as mySqlDB } from '../../db/mysql/client';
import { InjectMySqlDb } from '../../db/mysql/provider';
/**
 * `eq` is one of Drizzle's SQL condition helpers, used inside `.where()` /
 * `.on()` to build a parameterized equality check (e.g. `eq(employeeEntity.id, id)`
 * -> `employee.id = $1`), same idea as the raw `WHERE id = ${id}` in
 * `findByIdV2` below but composable and type-checked against the column.
 * Related helpers: `ne`, `gt`, `gte`, `lt`, `lte`, `isNull`, `isNotNull`,
 * `inArray`, `like`/`ilike`, and combinators `and()` / `or()` / `not()`.
 */
import { eq, sql } from 'drizzle-orm';
import { EmployeeCreateDto } from '../dto/employee-create.dto';
import { EmployeeUpdateDto } from '../dto/employee-update.dto';

const logger = new Logger('EmployeeRepository');

@Injectable()
export class EmployeeRepository {
  constructor(
    @InjectPgDb()
    private readonly _pgConnection: pgDB,
    @InjectMySqlDb()
    private readonly _mySqlConnection: mySqlDB
  ) {}

  async findById(id: string) {
    const [employee] = await this._pgConnection
      .select()
      .from(employeeEntity)
      .where(eq(employeeEntity.id, id))
      .limit(1);
    return employee;
  }

  async findByIdV2(
    id: string,
  ): Promise<typeof employeeEntity.$inferSelect | undefined> {
    try {
      const result = await this._pgConnection.execute(sql`
            SELECT
                id,
                first_name AS "firstName",
                last_name AS "lastName",
                designation,
                city,
                project_id AS "projectId",
                location_id AS "locationId",
                created_at AS "createdAt",
                updated_at AS "updatedAt",
                version
            FROM employee
            WHERE id = ${id}
            LIMIT 1
        `);
      return result.rows[0] as typeof employeeEntity.$inferSelect | undefined;
    } catch (error) {
      logger.error('Error executing query:', error.message);
      throw error;
    }
  }

  async create(dto: EmployeeCreateDto) {
    try {
      const [result] = await this._pgConnection
        .insert(employeeEntity)
        .values({
          firstName: dto.firstName,
          lastName: dto.lastName,
          designation: dto.designation,
          city: dto.city,
          locationId: dto.locationId,
        })
        .returning();
      return result;
    } catch (error) {
      logger.error('Error creating employee:', error.message);
      throw error;
    }
  }

  async update(id: string, dto: EmployeeUpdateDto) {
    try {
      const [result] = await this._pgConnection
        .update(employeeEntity)
        .set({
          firstName: dto.firstName,
          lastName: dto.lastName,
          designation: dto.designation,
          city: dto.city,
          locationId: dto.locationId,
        })
        .where(eq(employeeEntity.id, id))
        .returning();
      return result;
    } catch (error) {
      logger.error('Error updating employee:', error.message);
      throw error;
    }
  }

  async delete(id: string) {
    try{
      const [result] = await this._pgConnection
        .delete(employeeEntity)
        .where(eq(employeeEntity.id, id))
        .returning();
      return result;
    } catch (error) {
      logger.error('Error deleting employee:', error.message);
      throw error;
    }
  }

  /**
   * Employee joined with its project. `leftJoin` (not `innerJoin`) because
   * `employeeEntity.projectId` is nullable - an employee with no project
   * assigned must still be returned, just with `project: null`.
   */
  async findByIdWithProject(id: string) {
    const [result] = await this._pgConnection
      .select({
        employee: employeeEntity,
        project: projectEntity,
      })
      .from(employeeEntity)
      .leftJoin(projectEntity, eq(employeeEntity.projectId, projectEntity.id))
      .where(eq(employeeEntity.id, id))
      .limit(1);
    return result;
  }
}
