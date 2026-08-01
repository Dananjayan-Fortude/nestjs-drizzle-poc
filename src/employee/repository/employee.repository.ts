import { Injectable, Logger } from '@nestjs/common';
import { InjectDb } from '../../db/provider';
import type { DB } from '../../db/client';
import { employeeEntity } from '../../db/schema';
import { eq, sql } from 'drizzle-orm';

const logger = new Logger('EmployeeRepository');

@Injectable()
export class EmployeeRepository {
  constructor(
    @InjectDb()
    private readonly db: DB,
  ) {}

  async findById(id: string) {
    const [employee] = await this.db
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
      const result = await this.db.execute(sql`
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
}
