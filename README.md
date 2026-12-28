# Rental

Multi-tenant equipment rental management SaaS. Authentication, company onboarding, tenant
isolation and roles are in place, with inventory, customers, bookings, quotations, rental orders,
dispatch and returns. The dashboard shows the company's own figures.

## Stack

| Area      | Technology                                                                      |
| --------- | ------------------------------------------------------------------------------- |
| Workspace | npm workspaces, TypeScript 6 (strict), ESLint 10, Prettier 3                    |
| Web       | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui, Lucide, React Hook Form, Zod 4 |
| API       | Node.js, Express 5, Zod 4, Pino, Helmet                                         |
| Database  | PostgreSQL on Neon, Prisma 7 with the `pg` driver adapter                       |

Exact versions are recorded in each `package.json` and in `package-lock.json`.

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
    src/lib/           API client, public env, helpers
  api/                 Express backend
    src/               config, routes, controllers, services, middleware, lib, scripts
    prisma/            schema.prisma and migrations
packages/
  shared/              Types, enums and Zod schemas used by both apps
  config/              Shared TypeScript, ESLint and Prettier configuration
```

## Company, branches and staff

Settings holds the company profile, branches and staff. Staff join through an emailed link
(`/accept-invitation`) that works once and expires after 7 days.

**Invitation email needs `SMTP_URL` and `MAIL_FROM`.** Without them nothing is delivered; in
development the message, including the link, is written to the API log instead.

## Equipment and inventory

Equipment is tracked either unit by unit (serialized) or as a quantity per branch (bulk). Bulk
quantities change only through recorded adjustments, and open maintenance records hold stock out
of availability. Images are https links; no file upload service is configured.

## Customers

Customers belong to the company and are shared by every branch. A blank customer code is filled
in as `<prefix>-<number>`; the prefix is set in Settings → Company Profile. Matching email,
phone or tax numbers raise a warning and are still allowed.

## Bookings and availability

- A rental period includes its start and excludes its return time.
- Confirmed bookings hold stock. Pending ones hold it for the company's "pending booking hold" (Company Profile, default 24 hours, 0 holds nothing). Drafts, cancelled and completed bookings hold nothing.
- One calculation (`apps/api/src/services/availability.engine.ts`) serves the availability search, calendar and confirmation. Stock is branch stock minus maintenance, rented and unusable units, minus the peak of overlapping bookings.
- Confirming locks the equipment rows and rechecks inside the same transaction. Stock adjustments, new maintenance and unit changes take the same lock.
- Open maintenance has no end date, so it counts against every period.
- Later dispatch work should use `booking_allocations`, and must not also count booked stock as rented, or it is subtracted twice.

## Quotations and rental orders

- Set the tax rate, logo and default terms under Settings → Documents. Tax is 0 until you do.
- Pricing lives in `packages/shared/src/pricing.ts`, used by both the API and the form. Tax applies after discounts and charges; the security deposit is refundable, untaxed and outside the rental total.
- A quotation holds no stock. A rental order always rests on one confirmed booking, which holds the stock, so nothing is reserved twice. Converting creates or updates that booking after rechecking availability.
- Once ordered, a booking is changed only through its order.
- Quotations past their validity date are marked expired when next viewed.

## Dispatch and returns

- A rental order's status follows from its quantities; it is never set by hand, apart from "ready for dispatch" and closing an order whose remaining items will not go out.
- The order's booking stays the only reservation. Dispatched stock is shown as rented, and availability claims it through that booking, not twice. An overdue rental stays claimed until it is inspected back in.
- Receiving a return changes no stock. Inspection does: good items become available, damaged and incomplete ones get a maintenance record, and missing ones stay outstanding until returned or written off.
- Repair and replacement estimates are stored for later billing. Nothing is charged.

## Getting started

Requirements: Node.js 22.12+ or 24+, and npm 10+. Run all commands from the repository root.

```bash
npm install           # also generates the Prisma client
npm run dev              # web on http://localhost:3000, API on http://localhost:4000
```

Sign-in and registration need a database (see [Connecting Neon](#connecting-neon)). Without one,
`GET /api/v1/health` reports `"database": "not_configured"`.

## Environment variables

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

| File            | Variable                   | Required           | Purpose                                     |
| --------------- | -------------------------- | ------------------ | ------------------------------------------- |
| `apps/api/.env` | `DATABASE_URL`             | In production      | Neon **pooled** connection, used at runtime |
| `apps/api/.env` | `DIRECT_URL`               | For migrations     | Neon **direct** connection, used by the CLI |
| `apps/api/.env` | `JWT_ACCESS_SECRET`        | In production      | Signs access tokens, 32+ characters         |
| `apps/api/.env` | `SMTP_URL`, `MAIL_FROM`    | In production      | Password reset and invitations              |
| `apps/api/.env` | `APP_URL`                  | In production      | Web address used in emailed links           |
| `apps/api/.env` | `CORS_ORIGINS`             | In production      | Web origins allowed to make changes         |
| `apps/api/.env` | `TRUST_PROXY`              | No (`loopback`)    | Proxies trusted for the client IP           |
| `apps/api/.env` | `AUTH_RATE_LIMIT`          | No (`30`)          | Sign-in attempts per IP per 15 minutes      |
| `apps/api/.env` | `ACCESS_TOKEN_TTL_SECONDS` | No (`900`)         | Access token lifetime                       |
| `apps/api/.env` | `PORT`, `LOG_LEVEL`        | No                 | API port and log level                      |
| `apps/api/.env` | `NODE_ENV`                 | No (`development`) | Set `production` for Secure cookies         |
| `apps/web/.env` | `API_URL`                  | No (`:4000`)       | Where Next forwards `/api/v1` (build time)  |

The API validates its variables at startup and exits with a readable message if one is invalid.
`.env` files are git-ignored.

## Connecting Neon

1. Create a project in the Neon console.
2. Open **Connect** and copy the connection string with connection pooling **on** into
   `DATABASE_URL`, then with pooling **off** into `DIRECT_URL`. Changing `sslmode=require` to
   `sslmode=verify-full` keeps certificate verification explicit.
3. Verify and apply the migrations:

```bash
npm run db:check         # confirms the runtime connection
npm run db:deploy        # applies prisma/migrations to the database
```

Use `npm run db:migrate` afterwards, when you change the schema. It needs a throwaway "shadow"
database, which Prisma creates and drops on the server itself; use a Neon development branch.

The initial migration ends with one hand-written partial index (`user_roles_tenant_wide_key`).
Review each new migration and remove any statement that drops it.

## Commands

| Command                                      | Does                                        |
| -------------------------------------------- | ------------------------------------------- |
| `npm run dev`                                | Runs web and API with reload                |
| `npm run dev:web`, `npm run dev:api`         | Runs one app                                |
| `npm run build`, then `npm run start`        | Production build and run                    |
| `npm run typecheck`, `npm run lint`          | Static checks across the workspace          |
| `npm run format`                             | Formats everything with Prettier            |
| `npm run check`                              | Format check, typecheck, lint and build     |
| `npm run db:generate`, `npm run db:validate` | Prisma client generation, schema validation |
| `npm run db:studio`                          | Prisma Studio                               |
| `npm test -w @rental/api`                    | Integration tests on a temporary Postgres   |
| `npm run db:seed:demo -w @rental/api`        | Demo data for one existing test company     |

The seed script (`apps/api/src/scripts/seed-demo.ts`) fills the company of `test@gmail.com` with
construction-rental demo data. It creates no user or company, deletes nothing, can be run again,
and refuses to run with `NODE_ENV=production`.

## Authentication and tenancy

- **One origin.** The browser calls `/api/v1` on the web app, which forwards to the API, so all
  cookies are first-party. Tokens are only ever in HttpOnly cookies.
- **Tokens.** A 15-minute access JWT and a single-use refresh token that rotates. Replaying a used
  one revokes the session. A session lasts 1 day, or 30 with "Remember me".
- **Active company.** Stored on the server-side session. Tenant-scoped handlers take it from
  `tenantOf(res)`, never from the request. Only `POST /tenants/switch` accepts a tenant ID, and
  it checks membership.
- **Permissions.** Declared in `packages/shared/src/rbac.ts` and enforced with
  `requirePermission()`. A new permission also needs a migration that inserts it, and grants for
  existing roles.
- **Business types** are rows in `business_types`; add one with a migration.

| Route                                                             | Access          |
| ----------------------------------------------------------------- | --------------- |
| `POST /auth/register`, `/login`, `/refresh`, `/logout`            | Public          |
| `POST /auth/forgot-password`, `/reset-password`, `/check-email`   | Public          |
| `GET /business-types`                                             | Public          |
| `GET /auth/me`, `GET` and `POST /tenants`, `POST /tenants/switch` | Signed in       |
| `GET /tenants/current`                                            | `tenant:read`   |
| `PATCH /tenants/current`                                          | `tenant:update` |
| `GET /tenants/current/members`                                    | `member:read`   |
| `GET /tenants/current/roles`                                      | `role:read`     |
| `PUT /tenants/current/members/:membershipId/role`                 | `role:assign`   |

The tests start their own PostgreSQL from the `embedded-postgres` binaries and never touch the
database in `.env`.

## Conventions

**Design system.** Charcoal, electric lime and warm off-white, with Manrope headings and DM Sans
body text. All colours, radii and shadows are CSS variables in
[`apps/web/src/app/globals.css`](apps/web/src/app/globals.css), tuned separately for light and
dark. Components use token utilities (`bg-card`, `text-muted-foreground`), never raw colours.
Lime is a fill with charcoal on it, never text on a light background. Use `panel` for raised
surfaces, and `type-title`, `type-section` and `type-overline` for text roles.

**Components.** Buttons have `primary`, `secondary`, `outline`, `ghost`, `destructive` and `link`
variants; `icon` and `icon-sm` sizes make icon-only buttons, which need an `aria-label`. Toasts
use `toast` from `sonner`.

**Adding a module.** Each module already has a route folder under `apps/web/src/app/(app)/`;
replace its placeholder page. Navigation lives in `apps/web/src/config/navigation.ts`. On the API,
add `routes/v1/<name>.routes.ts` with a controller and service, then register it in
`routes/v1/index.ts`. Use the `validate()` middleware with schemas from `@rental/shared`.

**UI components.** Add more with `npx shadcn@latest add <name>` from `apps/web`, then check
that the generated imports use `@/lib/utils` and no unwanted dependency was added.

**Multi-tenancy.** Every tenant-owned table has `tenantId`, and relations between such tables use
composite `(tenantId, id)` foreign keys, so the database rejects cross-tenant links. It does not
filter queries: every query must still be scoped by the tenant of the authenticated user.
`Permission` and `BusinessType` are global catalogues. `UserRole.branchId` is null for a tenant-wide grant.

**Appearance preferences.** Accent color, density, corner style, motion and sidebar state are
managed in [`apps/web/src/lib/appearance/`](apps/web/src/lib/appearance/) and saved in
localStorage; color mode is handled by next-themes. Accent tokens all derive from `--brand`, so
components never name an accent color. To store preferences in user profiles later, replace the
adapter in `store.ts`.
