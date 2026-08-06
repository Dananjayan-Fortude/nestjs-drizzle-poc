import { designationEnum } from '../../db/postgres/schema';
export class EmployeeCreateDto {
  firstName: string;
  lastName: string;
  /**
   * `designationEnum` is the Drizzle `pgEnum` builder object itself, not a
   * type - `typeof designationEnum` would type this field as that builder,
   * not as an allowed value. `designationEnum.enumValues` is the actual
   * `['Developer', 'Tester', 'Manager', 'Lead']` array Drizzle attaches to
   * the builder, so `(typeof designationEnum.enumValues)[number]` gives the
   * real string-literal union the `employee.designation` column expects.
   */
  designation: (typeof designationEnum.enumValues)[number];
  city: string;
  locationId: string;
}