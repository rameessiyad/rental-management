import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrations must bypass Neon's connection pooler, so the CLI prefers DIRECT_URL.
// The datasource is omitted when unset, which keeps `generate` and `validate` usable
// without any database credentials.
const migrationUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  ...(migrationUrl ? { datasource: { url: migrationUrl } } : {}),
});
