import { Logger } from '@nestjs/common';
import { withReplicas } from 'drizzle-orm/mysql-core';
import { drizzle } from 'drizzle-orm/mysql2';
import mysql, { Pool } from 'mysql2/promise';

const logger = new Logger('MysqlClient');

// function createPoolWithConnectionStrings(
//   connectionString: string,
//   label: string,
// ): mysql.Pool {
//   const pool = mysql.createPool(connectionString);
//   pool.on('acquire', () => {
//     logger.log(`[${label}] mysql pool acquired`);
//   });
//   pool.on('connection', () => {
//     logger.log(`[${label}] mysql pool connected`);
//   });
//   pool.on('release', () => {
//     logger.log(`[${label}] mysql pool released`);
//   });
//   pool.on('enqueue', () => {
//     logger.log(`[${label}] mysql pool enqueue`);
//   });
//   return pool;
// }

// const poolConnection = createPoolWithConnectionStrings(
//   'mysql://root:admin@localhost/test',
//   'test',
// );

function createPoolWithHostConfig(
  host: string,
  port: number,
  username: string,
  password: string,
  database: string,
  label: string,
): Pool {
  const pool = mysql.createPool({
    host: host,
    port: port,
    user: username,
    password: password,
    database: database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    idleTimeout: 15000,
  });
  pool.on('acquire', () => {
    logger.log(`[${label}] mysql pool acquired`);
  });
  pool.on('connection', (connection) => {
    logger.log(`[${label}] mysql pool connected`);
    connection.on('error', (err) => {
      logger.error(`[${label}] mysql connection error: ${err.message}`, err.stack);
    });
  });
  pool.on('release', () => {
    logger.log(`[${label}] mysql pool released`);
  });
  pool.on('enqueue', () => {
    logger.log(`[${label}] mysql pool enqueue`);
  });
  return pool;
}

const writerPool = createPoolWithHostConfig(
  'localhost',
  3306,
  'mysql-ad-write',
  'mysql-ad-write',
  'test',
  'writer',
);

const readerPool = createPoolWithHostConfig(
  'localhost',
  3306,
  'mysql-ad-read',
  'mysql-ad-read',
  'test',
  'reader',
);

const reader = drizzle(readerPool, { logger: true });
const writer = drizzle(writerPool, { logger: true });

const mysqldb = withReplicas(writer, [reader]);

export { writerPool, readerPool };

export type DB = typeof mysqldb;

export default mysqldb;
