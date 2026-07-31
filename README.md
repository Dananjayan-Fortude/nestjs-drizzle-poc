# brandix-microservice-template-nestjs

A production-ready **NestJS microservice template** for the RAPID platform at Fortude/Brandix. Teams fork this repository and build their own service logic on top of it, inheriting all platform conventions, integrations, and infrastructure patterns out of the box.

**Author:** Krishantha Dinesh

---

## Purpose

This template eliminates boilerplate for every new RAPID microservice by providing:

- Remote configuration loading and validation at startup
- Platform-standard logging, error handling, and HTTP timeout management via `@brandix-ict/rapid-core`
- Kafka producer/consumer infrastructure with auto-restart
- Redis caching
- PostgreSQL, MSSQL, and MongoDB database wiring
- New Relic APM integration
- Bull queue support
- A consistent project structure that all RAPID services share

---

## Requirements

| Tool | Version |
|------|---------|
| Node.js | >= 24.0.0 |
| npm | >= 10.0.0 |
| NestJS CLI | ^11.0.0 |

Use [nvm](https://github.com/nvm-sh/nvm) to manage the Node version:

```bash
nvm use
```

> A `.nvmrc` file at the project root pins the correct Node version.

---

## Getting Started

### 1. Clone and install dependencies

```bash
git clone <your-forked-repo-url>
cd rapid-example-service
npm install
```

> **Note:** `.npmrc` is pre-configured with `legacy-peer-deps=true` and the private GitHub Packages registry for `@brandix-ict/rapid-core`. Ensure you have a valid `NPM_TOKEN` with access to the `brandix-ict` GitHub Packages registry.

### 2. Ensure remote configuration is published

This service does **not** use a local `.env` file. Configuration is fetched at startup from the RAPID Configuration Service:

```
GET {CONFIGURATION_BASE_URL}/{SERVICE_NAME}/{STAGE}
```

Before running the service, make sure your configuration is published under the correct `SERVICE_NAME` and `STAGE` in the RAPID Configuration Service for your environment.

### 3. Run the service

```bash
# Development (watch mode) — targets dev configuration service
npm run start:dev

# Debug mode
npm run start:debug

# QA environment
npm run start:qa

# UAT environment
npm run start:uat

# Production
npm run start:prod
```

The `start:dev` and `start:debug` scripts automatically set `STAGE=dev`, `CONFIGURATION_BASE_URL`, and `SERVICE_NAME`. For other environments, these are injected via the respective npm script.

---

## Project Structure

```
src/
├── app.module.ts                     # Root module — wires all modules together
├── main.ts                           # Bootstrap, global pipes, filters, shutdown
│
├── service-configuration/            # Remote config module (dynamic, forRoot)
│   └── service-configuration/
│       ├── configuration.schema.ts   # Joi validation schema for all config keys
│       ├── configuration.service.ts  # Fetches and validates remote config at startup
│       └── service-configuration.module.ts
│
├── exception-handler/                # Custom exception infrastructure (global)
│   ├── exceptions/                   # Domain-specific exception classes
│   ├── exception-factory.service.ts  # Factory for creating typed exceptions
│   ├── global-exception-filters.ts   # GlobalExceptionFilter + GlobalExampleExceptionFilter
│   └── exception-handler.module.ts
│
├── kafka/                            # Kafka producer/consumer abstraction
│   ├── consumer/                     # KafkaConsumer interface, KafkaJsConsumer impl,
│   │                                 #   ConsumerRegistry (lifecycle + CRASH-driven reconnect + DLQ)
│   ├── producer/                     # KafkaProducer interface, self-healing KafkaJsProducer,
│   │                                 #   ProducerService (retry-with-backoff)
│   ├── observability/                # ConsumerObservability hook + Pino-based default
│   ├── topic-consumer.ts             # Abstract base every per-topic consumer extends
│   ├── reconnect.ts                  # Backoff + abortableSleep + retryWithBackoff
│   ├── types.ts                      # MessageContext, ConsumerObservability
│   └── kafka.module.ts
│
├── event-processors/                 # Per-topic consumers (one class per topic)
│   └── example-order/                # Reference flow for aws.rapid.appevents.example-order.create.1
│       ├── example-order-create.constants.ts    # topic, groupId, event type
│       ├── example-order-create.dto.ts          # CreateExampleOrderInput + ExampleOrderCreateEvent
│       ├── example-order-create.consumer.ts     # ExampleOrderCreateConsumer (validate + log)
│       └── example-order-create.controller.ts   # POST /example-order/create publishes the event
│
├── cache/                            # Redis cache facade
│   ├── cache.service.ts              # getOrSet / get / set / delete / deleteByPattern / has / ttl
│   ├── cache.module.ts               # owns RedisModule.forRootAsync + default observability
│   ├── types.ts                      # CacheObservability hook
│   └── observability/                # Default Pino-based hit/miss/error logger
│
├── util/                             # Shared utilities
│   ├── http-client.service.ts        # Axios HTTP client; HTTP response cache via CacheService.getOrSet
│   ├── m3-client.service.ts          # M3 REST datasource client (extends HttpClientService)
│   ├── response-handler.service.ts   # Standardised response shaping
│   ├── sleep.ts                      # Async sleep utility
│   └── util.module.ts                # HTTP wiring (imports CacheModule for HttpClientService)
│
├── auth/                             # Authentication module (Ironhide placeholder)
├── example/                          # Reference implementations:
│                                     #   - ExampleController (simple HTTP-client call)
│                                     #   - EmployeeController (REST CRUD + TypeORM + DTO validation)
├── notification/                     # Notification module
└── rnd/                              # Ping controller for health/smoke testing
```

---

## Configuration Schema

The remote configuration payload is validated against a Joi schema on startup. The service **will not start** if validation fails. The expected top-level keys are:

| Key | Description |
|-----|-------------|
| `service` | Port, service name, stage |
| `database.pg` | PostgreSQL connection details |
| `database.mssql` | MSSQL connection details |
| `database.redis` | Redis connection details |
| `datasource.m3` | M3 REST API credentials |
| `logger.pinoHttp` | Pino logger settings |
| `kafka` | Broker URLs, topics, group IDs, retry config |
| `bull.redis` | Bull queue Redis connection |

See [src/service-configuration/service-configuration/configuration.schema.ts](src/service-configuration/service-configuration/configuration.schema.ts) for the full schema.

---

## What's Included

### `@brandix-ict/rapid-core`

The private RAPID core library provides:

| Feature | Details |
|---------|---------|
| `CoreModule` | Registers timeout and correlation config globally. Called with `CoreModule.forRoot({ timeout, correlationPrefix })` |
| `CorrelationMiddleware` | Injects a correlation ID into every request (excludes `/health`) |
| `GlobalHttpExceptionFilter` | Catches and formats all HTTP exceptions |
| `HttpRequestTimeoutInterceptor` | Enforces the configured request timeout on all endpoints |
| `ShutdownSequencer` | Handles graceful shutdown of the HTTP server and NestJS app |
| `RapidLogger` | Structured Pino logger |

### Kafka

The Kafka layer is built around a per-topic-consumer pattern with strict manual offset commit and CRASH-event-driven reconnect.

- **`TopicConsumer<TPayload>`** - abstract base that every per-topic consumer extends. Service teams write one class per topic, override `topic` / `groupId` / `handle()` (and optionally `validate()` / `dlqEnabled` / `dlqMaxAttempts`), and the registry wires everything else.
- **`ConsumerRegistry`** - owns lifecycle for all registered consumers. Listens to the KafkaJS `CRASH` event and reconnects with exponential backoff (1s -> 2s -> ... capped at 60s + jitter, unbounded attempts so 15+ minute broker outages are absorbed).
- **`ProducerService`** - single multi-topic producer with self-healing send: failures dispose and recreate the underlying kafkajs producer, retry-with-backoff happens transparently.
- **`autoCommit: false`** is enforced inside `KafkaJsConsumer.consume()`. Offset commits only happen after `handle()` returns successfully (or after a DLQ forward).
- **DLQ is opt-in per topic** (`dlqEnabled = false` by default). When off, failures crash the consumer and replay the same offset on reconnect - the queue builds lag, forcing manual intervention. When on, after `dlqMaxAttempts` failures the message is forwarded to `<topic>.dlq` with `x-original-topic` / `x-attempts` / `x-error` headers.
- **Observability** via the `ConsumerObservability` interface. Default impl is Pino-based (`LoggingConsumerObservability`); swap by re-providing the `CONSUMER_OBSERVABILITY` token.

#### Reference flow: `aws.rapid.appevents.example-order.create.1`

The template ships a complete loop for a single example topic so you can run it, hit an endpoint, and watch the consumer process the message.

| Side | What it does |
|---|---|
| `POST /example-order/create` | [ExampleOrderCreateController](src/event-processors/example-order/example-order-create.controller.ts) validates the body, wraps it in an [ExampleOrderCreateEvent](src/event-processors/example-order/example-order-create.dto.ts) (adds `id` + `occurredAt`), publishes to Kafka with `x-correlation-id` propagated from the HTTP request. |
| Consumer | [ExampleOrderCreateConsumer](src/event-processors/example-order/example-order-create.consumer.ts) auto-subscribes on boot, runs the same class-validator rules in `validate()`, logs the message, and commits the offset. |

Try it once the service is running:

```bash
curl -X POST http://localhost:3001/example-order/create \
  -H "Content-Type: application/json" \
  -d '{"name":"hello","description":"first event","amount":42}'
# -> { "eventId": "<uuid>", "topic": "aws.rapid.appevents.example-order.create.1", "status": "published" }
```

Then check the logs - you should see the consumer pick up the message it just published.

### Redis Cache

`CacheService` (in `CacheModule`) is the project's caching facade. The 90% case is `getOrSet` - cache-aside with stampede protection, JSON serialisation, and graceful degradation in one call:

```typescript
const user = await this._cache.getOrSet(`user:${id}`, 60, () => this._userRepo.findOne(id));
```

What it gives you out of the box:

| Concern | Behaviour |
|---|---|
| Cache-aside | `getOrSet(key, ttl, fn)` - returns cached value or computes, stores, returns. |
| Stampede protection | Concurrent `getOrSet` calls for the same key share one upstream computation (in-process single-flight). |
| Type safety + serialisation | `get<T>(key)` / `set<T>(key, value, ttl)` - JSON is automatic. |
| Key naming | Developers own the full key. The project-wide prefix is enforced at the ElastiCache connection (Redis ACL) - the cluster refuses keys outside the allowed namespace, so no service-side prefixing is needed. Cross-service cache reads are intentional. |
| Graceful degradation | Redis errors are logged, not thrown. Reads on outage return `null` (cache miss); writes are no-ops. Service stays up. |
| Pattern delete | `deleteByPattern('user:123:*')` uses SCAN (not KEYS), safe at scale. |
| TTL discipline | `ttlSeconds > 0` required - no accidental immortal keys. |
| Observability | `CacheObservability` interface (default Pino impl ships); swap by re-providing the `CACHE_OBSERVABILITY` token for Prometheus / NewRelic / OTel. |

`HttpClientService.get(url, cachettl)` delegates to `CacheService.getOrSet` under the hood, so HTTP responses get the same stampede protection automatically when a TTL is passed. Connection settings are configured from remote config (`database.redis.*`).

### Exception Handling

Two layers:

1. **`GlobalExampleExceptionFilter`** — catches domain-specific `ExampleException` (extends `HttpException`) and formats the response.
2. **`GlobalExceptionFilter`** — catches all remaining unhandled exceptions as a fallback.

Filters are registered in order in `main.ts` — the domain filter runs first. `ExceptionFactoryService` (globally available) provides a clean API for creating typed exceptions anywhere in the application.

### HTTP Client & M3

- `HttpClientService` — a thin wrapper over `@nestjs/axios` with TLS support via a custom `httpsAgent`.
- `M3ClientService` — extends `HttpClientService` for M3 REST API calls, using credentials from remote config.

### Response Handler

`ResponseHandlerService` provides standardised response shaping for REST endpoints.

### Database

- **PostgreSQL** via TypeORM (`@nestjs/typeorm`) — configured from `database.pg.*`
- **MongoDB** via Mongoose (`@nestjs/mongoose`)
- **MSSQL** via `mssql`

### Observability

- **Logging:** `nestjs-pino` (structured JSON logs) configured from `logger.pinoHttp.*`
- **APM:** New Relic agent (`newrelic`) bootstrapped in `main.ts`

---

## Using This Template

When forking this template for a new service:

1. Update `name` in `package.json` to your service name.
2. Update `SERVICE_NAME` in the npm scripts to match the name registered in the RAPID Configuration Service.
3. Update `correlationPrefix` in `CoreModule.forRoot(...)` inside `app.module.ts`.
4. Update the Kafka `clientId` in [src/kafka/consumer/kafkaJs-consumer.ts](src/kafka/consumer/kafkaJs-consumer.ts) to match your service name (currently `brandix-microservice-template-nestjs`).
5. Remove or replace the `example`, `notification`, and `rnd` modules with your own domain modules.
6. Extend `configuration.schema.ts` if your service requires additional config keys.
7. Add your domain-specific exceptions in `src/exception-handler/exceptions/`.

---

## Running Tests

```bash
# Unit tests
npm run test

# Unit tests in watch mode
npm run test:watch

# Test coverage report
npm run test:cov

# E2E tests
npm run test:e2e
```

All test commands inject the `dev` environment variables automatically.

---

## Build

```bash
npm run build
```

Output is compiled to the `dist/` directory.

---

## License

Copyright &copy; Fortude. All rights reserved.
