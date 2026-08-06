/**
 * Plain-TS mirror of the values in `designationEnum` (schema.ts's
 * `pgEnum('designation', [...])`), meant for use in application code (DTOs,
 * service logic, etc.) where you don't want to import from the schema file
 * directly.
 *
 * Note this is a class with instance properties, not a TypeScript `enum` -
 * so `DesignationEnum.DEVELOPER` won't work; you'd need `new
 * DesignationEnum().DEVELOPER`, which is an awkward way to get a constant
 * string. A `const enum`/plain `enum DesignationEnum { ... }`, or a
 * `const DESIGNATIONS = ['Developer', 'Tester', 'Manager', 'Lead'] as const`
 * array, would be the more idiomatic shape here.
 *
 * Also: this list is a second, independent copy of the same four values
 * declared in schema.ts's `pgEnum(...)`. Nothing ties the two together, so
 * adding/removing a designation means remembering to update both files -
 * they can silently drift out of sync. Nothing in the codebase currently
 * imports this class either.
 */
export class DesignationEnum {
  DEVELOPER = 'Developer';
  TESTER = 'Tester';
  MANAGER = 'Manager';
  LEAD = 'Lead';
}
