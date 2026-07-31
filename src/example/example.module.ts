import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExampleController } from './example.controller';
import { ExampleService } from './example.service';
import EmployeeController from './employee.controller';
import EmployeeService from './employee.service';
import EmployeeEntity from './entity/employee.entity';

/**
 * Reference implementations for service teams. Two illustrative endpoints:
 *
 *  - ExampleController (GET /example) - minimal HTTP-client call demo
 *  - EmployeeController (REST CRUD)   - TypeORM repository pattern, DTO
 *    validation via class-validator, and ExceptionFactoryService usage
 *
 * `HttpClientService` and `ExceptionFactoryService` come from
 * `@brandix-ict/brandix-utils` via the app-global `PlatformModule` - no need
 * to import anything brandix-utils-related here.
 *
 * Strip this module and add your own domain modules when forking the template.
 */
@Module({
  imports: [TypeOrmModule.forFeature([EmployeeEntity])],
  controllers: [ExampleController, EmployeeController],
  providers: [ExampleService, EmployeeService],
  exports: [ExampleService],
})
export class ExampleModule {}
