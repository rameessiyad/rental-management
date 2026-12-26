# Rental

Multi-tenant equipment rental management SaaS. **Phase 1: foundation only.** There are no rental
business modules and no authentication yet; the dashboard shows static sample data.

## Stack

| Area      | Technology                                                                      |
| --------- | ------------------------------------------------------------------------------- |
| Workspace | pnpm 12 workspaces, TypeScript 6 (strict), ESLint 10, Prettier 3                |
| Web       | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui, Lucide, React Hook Form, Zod 4 |
| API       | Node.js, Express 5, Zod 4, Pino, Helmet                                         |
| Database  | PostgreSQL on Neon, Prisma 7 with the `pg` driver adapter                       |

Exact versions are recorded in each `package.json` and in `pnpm-lock.yaml`.

Some packages are deliberately not on their newest major:

- **TypeScript 6**, because `typescript-eslint` does not support TypeScript 7 yet.
- **Prisma 7**, because Prisma 8 is a redesigned product and `@prisma/client` is still on 7.
- **No `eslint-config-next`**, because a plugin inside it does not support ESLint 10. The Next.js
  and React Hooks plugins are configured directly instead. This also leaves out the JSX
  accessibility lint rules.

## Structure

```text
apps/
  web/                 Next.js frontend
    src/app/           Routes: (auth)/login, (app)/dashboard and module pages
    src/components/    ui (shadcn), layout, common, brand, theme, auth, dashboard
    src/config/        Navigation and preferences
    src/lib/           API client, public env, sample data
  api/                 Express backend
    src/               config, routes, controllers, services, middleware, lib, scripts
    prisma/            schema.prisma and migrations
packages/
  shared/              Types, enums and Zod schemas used by both apps
  config/              Shared TypeScript, ESLint and Prettier configuration
```

## Getting started

Requirements: Node.js 22.12+ or 24+, and pnpm 12 (`npm install -g pnpm@12`).

```bash
pnpm install          # also generates the Prisma client
pnpm dev              # web on http://localhost:3000, API on http://localhost:4000
```

Both apps run without a database. `GET /api/v1/health` then reports `"database": "not_configured"`.

## Environment variables

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

| File                  | Variable              | Required                     | Purpose                                     |
| --------------------- | --------------------- | ---------------------------- | ------------------------------------------- |
| `apps/api/.env`       | `DATABASE_URL`        | In production                | Neon **pooled** connection, used at runtime |
| `apps/api/.env`       | `DIRECT_URL`          | For migrations               | Neon **direct** connection, used by the CLI |
| `apps/api/.env`       | `PORT`                | No (`4000`)                  | API port                                    |
| `apps/api/.env`       | `NODE_ENV`            | No (`development`)           | `development`, `test` or `production`       |
| `apps/api/.env`       | `LOG_LEVEL`           | No (`info`)                  | Pino log level                              |
| `apps/api/.env`       | `CORS_ORIGINS`        | No (`http://localhost:3000`) | Comma-separated allowed browser origins     |
| `apps/web/.env.local` | `NEXT_PUBLIC_API_URL` | No (`http://localhost:4000`) | API base URL, inlined at build time         |

The API validates its variables at startup and exits with a readable message if one is invalid.
`.env` files are git-ignored.

## Connecting Neon

1. Create a project in the Neon console.
2. Open **Connect** and copy the connection string with connection pooling **on** into
   `DATABASE_URL`, then with pooling **off** into `DIRECT_URL`. Changing `sslmode=require` to
   `sslmode=verify-full` keeps certificate verification explicit.
3. Verify and apply the initial migration:

```bash
pnpm db:check         # confirms the runtime connection
pnpm db:deploy        # applies prisma/migrations to the database
```

Use `pnpm db:migrate` afterwards, when you change the schema. It needs a throwaway "shadow"
database, which Prisma creates and drops on the server itself; use a Neon development branch.

The initial migration ends with one hand-written partial index (`user_roles_tenant_wide_key`).
Review each new migration and remove any statement that drops it.

## Commands

| Command                           | Does                                        |
| --------------------------------- | ------------------------------------------- |
| `pnpm dev`                        | Runs web and API with reload                |
| `pnpm dev:web`, `pnpm dev:api`    | Runs one app                                |
| `pnpm build`, then `pnpm start`   | Production build and run                    |
| `pnpm typecheck`, `pnpm lint`     | Static checks across the workspace          |
| `pnpm format`                     | Formats everything with Prettier            |
| `pnpm check`                      | Format check, typecheck, lint and build     |
| `pnpm db:generate`, `db:validate` | Prisma client generation, schema validation |
| `pnpm db:studio`                  | Prisma Studio                               |

## Conventions

**Theming.** All colours are CSS variables in
[`apps/web/src/app/globals.css`](apps/web/src/app/globals.css), tuned separately for light and
dark. Components use token utilities (`bg-card`, `text-muted-foreground`), never raw colours. Text
roles use `type-title`, `type-section` and `type-overline`.

**Adding a module.** Each module already has a route folder under `apps/web/src/app/(app)/`;
replace its placeholder page. Navigation lives in `apps/web/src/config/navigation.ts`. On the API,
add `routes/v1/<name>.routes.ts` with a controller and service, then register it in
`routes/v1/index.ts`. Use the `validate()` middleware with schemas from `@rental/shared`.

**UI components.** Add more with `pnpm dlx shadcn@latest add <name>` from `apps/web`, then check
that the generated imports use `@/lib/utils` and no unwanted dependency was added.

**Multi-tenancy.** Every tenant-owned table has `tenantId`, and relations between such tables use
composite `(tenantId, id)` foreign keys, so the database rejects cross-tenant links. It does not
filter queries: every query must still be scoped by the tenant of the authenticated user.
`Permission` is a global catalogue. `UserRole.branchId` is null for a tenant-wide grant.
