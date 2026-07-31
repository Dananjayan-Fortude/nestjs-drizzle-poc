import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';

/**
 * Reference TypeORM entity. Demonstrates:
 *   - UUID primary keys (server-generated)
 *   - Column length constraints (validation belongs on DTOs, but length caps
 *     belong on the schema for DB-level safety)
 *   - createdAt / updatedAt timestamps (audit basics)
 *   - VersionColumn for optimistic locking - TypeORM throws on stale save
 *   - Secondary indexes on foreign-key-like columns for query performance
 */
@Entity({ name: 'employee', schema: 'public' })
@Index(['projectId'])
@Index(['locationId'])
export default class EmployeeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  firstName: string;

  @Column({ length: 100 })
  lastName: string;

  @Column({ length: 100 })
  designation: string;

  @Column({ length: 100, nullable: true })
  city?: string;

  @Column('uuid')
  projectId: string;

  @Column('uuid')
  locationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  /** Increments on every save; TypeORM uses this for optimistic locking. */
  @VersionColumn()
  version: number;
}
