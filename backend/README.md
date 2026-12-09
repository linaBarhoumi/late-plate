<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It installs `@nestjs/observe`, wires it into `AppModule` and `main.ts`, and writes the app key and secret into `.env`, which every `nest start` script (`start`, `start:dev`, `start:debug`) then loads. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand:

```bash
$ npm install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/sdk) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

## PostgreSQL connection and SSL

The NestJS application and TypeORM CLI use the same connection configuration in `src/database/database.config.ts`.
Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` in the process environment or the local environment file. All five are required; startup and CLI loading fail with a clear message when one is missing or invalid.

SSL is controlled by `DB_SSL_MODE`:

- With `NODE_ENV=development` or `NODE_ENV=test`, the default is `disable`, suitable for a local PostgreSQL instance. In these environments, `require` uses TLS without certificate verification, and `verify-full` verifies the server certificate and hostname.
- In production, staging, or when `NODE_ENV` is unset, the default is `verify-full`. `disable` and `require` are only allowed with `NODE_ENV=development` or `NODE_ENV=test`; the application will not silently fall back to unverified TLS.
- `DB_SSL_CA_FILE` is optional with `verify-full`. Set it to the path of a trusted CA certificate when the database certificate chain is not trusted by the host runtime. Relative paths are resolved from the process working directory.

For Supabase, copy the current connection parameters from the project's **Connect** panel and select **Session pooler**. Keep its host, port, user, and database values as provided; this backend uses the separate `DB_*` variables rather than a connection URL. For production, use `DB_SSL_MODE=verify-full`. Supabase documents downloading the project's database CA certificate from Database Settings and using it for `verify-full`; configure its path with `DB_SSL_CA_FILE` if the runtime does not already trust that CA. The pooler hostname must match the certificate. Check the dashboard's current pooler parameters and certificate rather than assuming values from another project. See [Supabase's Session Pooler connection guidance](https://supabase.com/docs/guides/database/psql) and [Postgres SSL modes](https://supabase.com/docs/guides/platform/ssl-enforcement).

The checked-in `.env.example` is configured for local development and does not establish the current Supabase Session Pooler settings. Do not copy local connection settings into production.

## Pickup QR codes

Set `LATE_PLATE_WEB_URL` to the public base URL of the Late Plate web app. Pickup QR codes link to `/merchant/reservations` and carry only the opaque, single-use pickup token in the URL fragment. Configure the production URL on the backend deployment; local development can use a local frontend URL.

## One-time Rescue Points migration on Render

The standard `npm run migration:run` command runs **all** pending migrations. To apply only `CreateRescuePointTransactions1796500001000`, use the dedicated `npm run migration:run:rescue-points` command from a temporary Render Cron Job. The runner selects that migration by name, verifies the existing migration-history table, prerequisite tables, UUID function, and migration/table state, then applies and records only that migration in one transaction. It fails closed on missing prerequisites or inconsistent state. It does not run seeders, synchronize schemas, or print database credentials or row values.

To prepare a one-time production run:

1. Review and deploy the code containing the dedicated runner to a branch available to Render. Do not use the ordinary API web service's start command for this task.
2. In Render, create a temporary Cron Job from the same repository and approved branch. Set its Root Directory to `backend` (or use `cd backend` in the commands if the service uses the repository root).
3. Use Build Command `npm ci && npm run build` and Start Command `npm run migration:run:rescue-points`.
4. Attach the same protected environment group as the backend service so the job receives the existing `DB_*`, `DB_SSL_MODE`, and optional CA-file settings. Do not paste credentials into commands, source files, or logs. Restrict permission to trigger this job to authorized operators.
5. Choose an infrequent schedule, deploy the temporary job, and use **Trigger Run** for the approved one-time execution. The runner itself never calls TypeORM's all-pending migration command.
6. Confirm the job exits successfully and verify the migration using `npm run typeorm -- migration:show` plus the read-only verification queries in the database operations runbook. Run `migration:show` only after the runner has confirmed the migration-history table exists: TypeORM's command creates that table if it is missing. Delete the temporary Cron Job after verification so it cannot run again on its schedule.

The runner is intentionally idempotent when both the table and migration record already exist. It stops without applying anything if the migration history table is missing, if only the table or only the migration record exists, or if `users`, `reservations`, or `extensions.uuid_generate_v4()` is unavailable. In any such case, inspect the state and resolve it separately; do not switch to `npm run migration:run` or manually mark the migration as applied.

## PostgreSQL extension prerequisites

The first migration, `1795300000000-EnableRequiredExtensions`, installs the
extensions required by the schema and spatial queries: `uuid-ossp` supplies
`uuid_generate_v4()`, and PostGIS supplies the `geography` type and the
`ST_*` functions used by shops and listings. It creates an `extensions` schema
if needed and uses `CREATE EXTENSION IF NOT EXISTS`; it does not remove
extensions when rolled back. The runtime and TypeORM CLI disable TypeORM's
implicit extension installer so it cannot pre-install extensions into `public`
before this migration runs. Both use `public,extensions` as the PostgreSQL
search path so unqualified types and functions remain resolvable.

Supabase supports both extensions. Its documentation recommends enabling
PostGIS in the dedicated `extensions` schema. The prerequisite migration does
that for a fresh database. On Supabase, confirm both `postgis` and `uuid-ossp`
are enabled under **Database → Extensions** before applying schema migrations.
If the migration role cannot install them, enable them there (or with the
Supabase SQL editor using `CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH
SCHEMA extensions;` and `CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA
extensions;`) and then rerun the application migration process. Keep
`extensions` out of the Data API exposed schemas. Existing installations are
not relocated by `IF NOT EXISTS`; if PostGIS is already installed in another
schema, retain its current placement and ensure that schema is in the
connection search path. PostGIS cannot normally be moved with `ALTER EXTENSION
... SET SCHEMA`; doing so requires a controlled migration process, and
dropping/recreating it can remove dependent spatial columns and objects. The
application migration does not relocate already installed extensions. Other
PostgreSQL providers may omit these extensions or deny
`CREATE EXTENSION`; check provider support/privileges before deployment. For a
fresh standalone PostgreSQL database, use a server build that includes PostGIS
and run the normal ordered migrations with a role permitted to install both
extensions.

To validate migration execution safely, use a disposable local PostgreSQL
instance with PostGIS installed, an empty database, and a role allowed to
create extensions. Apply the migration set there, then discard the database.
Do not use the shared Supabase project for this validation.

## Isolated PostgreSQL integration tests

The opt-in integration suite uses Testcontainers to start and own a fresh
`postgis/postgis:16-3.4` container with random credentials, a random published
port, and a generated `late_plate_it_...` database name. It does not import the
application module or CLI data source, read `.env`, consume `DB_*` settings, or
use the Compose service or its persistent volume. Tests verify the connected
database identity before running real migrations. Test fixtures are deleted by
their generated IDs; teardown closes the TypeORM connection and stops only the
container created by that test process. A missing Docker daemon fails clearly
and does not trigger a database fallback.

Run from `backend` after Docker is running:

```powershell
$env:LATE_PLATE_RUN_INTEGRATION_TESTS = 'true'
npm.cmd run test:integration
Remove-Item Env:\LATE_PLATE_RUN_INTEGRATION_TESTS
```

On macOS/Linux, use
`LATE_PLATE_RUN_INTEGRATION_TESTS=true npm run test:integration`.
