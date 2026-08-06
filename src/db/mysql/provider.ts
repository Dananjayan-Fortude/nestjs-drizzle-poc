import { Inject } from "@nestjs/common";
import mysqldb from "./client";

export const DB_PROVIDER = 'MySqlDbProvider';

export const InjectMySqlDb = () => Inject(DB_PROVIDER);

export const mysqlDbProvider = {
  provide: DB_PROVIDER,
  useValue: mysqldb,
};