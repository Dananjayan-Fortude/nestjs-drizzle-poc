import * as Joi from 'joi';

const configValidationSchema = Joi.object({
  service: {
    id: Joi.string().required(),
    serviceName: Joi.string().required(),
    stage: Joi.string().required(),
    port: Joi.number().required().default(3080),
  },
  datasource: {
    m3: {
      rest: {
        url: Joi.string().optional(),
        username: Joi.string().optional(),
        password: Joi.string().optional(),
      },
    },
  },
  database: {
    pg: {
      hostname: Joi.string().required(),
      port: Joi.number().required(),
      database: Joi.string().required(),
      username: Joi.string().required(),
      password: Joi.string().required(),
      synchronize: Joi.boolean().optional().default(false),
    },
    mssql: {
      hostname: Joi.string().required(),
      port: Joi.number().required(),
      database: Joi.string().required(),
      schema: Joi.string().required(),
      username: Joi.string().required(),
      password: Joi.string().required(),
    },
    redis: {
      host: Joi.string(),
      port: Joi.number().required(),
      username: Joi.string().optional().allow('', null),
      password: Joi.string().optional().allow('', null),
    },
  },
  logger: {
    pinoHttp: {
      name: Joi.string().default('RAPID'),
      level: Joi.string()
        .valid('trace', 'debug', 'info', 'warn', 'error', 'fatal')
        .default('info'),
      prettyPrint: Joi.boolean().default(false),
      useLevelLabels: Joi.boolean().default(true),
      autoLogging: Joi.boolean().optional().default(false),
      redact: Joi.array(),
    },
  },
  bull: {
    redis: {
      hostname: Joi.string().optional().allow(''),
      port: Joi.string().optional().allow(''),
      username: Joi.string().optional().allow('', null),
      password: Joi.string().optional().allow('', null),
    },
  },
  kafka: {
    'event-manage': {
      maxRetryAllow: Joi.number().required(),
    },
    eventProducers: {
      'rapid-example': {
        topic: Joi.string().optional().allow(''),
      },
    },
    eventListners: {
      'rapid-example': {
        groupId: Joi.string().optional().allow(''),
        topic: Joi.string().optional().allow(''),
      },
    },
    broker: {
      url: Joi.array().required(),
    },
    topics: Joi.array().required(),
    groupId: Joi.string().required(),
    sessionTimeout: Joi.number().required(),
    retries: Joi.number().required(),
    produceRetries: Joi.number().required(),
  },
});
export default configValidationSchema;
