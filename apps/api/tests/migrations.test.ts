import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import pg from "pg";
import { API_ROOT, prismaCli, startPostgres } from "./helpers/postgres";

const INIT = "20261226000000_init";
let postgres: Awaited<ReturnType<typeof startPostgres>>;
let client: pg.Client;

before(async () => {
  postgres = await startPostgres();
  client = new pg.Client({ connectionString: postgres.url });
  await client.connect();
});

after(async () => {
  await client?.end();
  await postgres?.stop();
});

/** Applies only the first migration, as a database from the previous release would be. */
async function deployInitialSchema() {
  const migrations = path.join(API_ROOT, "prisma/migrations");
  const directory = await mkdtemp(path.join(API_ROOT, ".migrate-test-"));
  try {
    await mkdir(path.join(directory, "migrations", INIT), { recursive: true });
    for (const file of [`${INIT}/migration.sql`, "migration_lock.toml"]) {
      await copyFile(path.join(migrations, file), path.join(directory, "migrations", file));
    }
    const config = path.join(directory, "prisma.config.ts");
    await writeFile(
      config,
      `import { defineConfig } from "prisma/config";
export default defineConfig({
  schema: ${JSON.stringify(path.join(API_ROOT, "prisma/schema.prisma"))},
  migrations: { path: ${JSON.stringify(path.join(directory, "migrations"))} },
  datasource: { url: process.env.DIRECT_URL! },
});`,
    );
    prismaCli(postgres.url, ["migrate", "deploy", "--config", config]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

describe("migrations", () => {
  it("keeps existing users and role grants when upgrading", async () => {
    await deployInitialSchema();
    await client.query(`
      INSERT INTO tenants (id, name, slug, updated_at)
        VALUES ('00000000-0000-0000-0000-000000000001', 'Old Co', 'old-co', now());
      INSERT INTO users (id, tenant_id, email, full_name, status, updated_at)
        VALUES ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001',
                'Old.User@Example.com', 'Old User', 'ACTIVE', now());
      INSERT INTO roles (id, tenant_id, name, is_system, updated_at)
        VALUES ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001',
                'Owner', true, now());
      INSERT INTO user_roles (id, tenant_id, user_id, role_id)
        VALUES ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001',
                '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003');
    `);

    prismaCli(postgres.url, ["migrate", "deploy"]);

    const { rows } = await client.query(`
      SELECT u.email, r.key, m.status FROM users u
      JOIN tenant_memberships m ON m.user_id = u.id
      JOIN user_roles ur ON ur.user_id = u.id AND ur.tenant_id = m.tenant_id
      JOIN roles r ON r.id = ur.role_id`);
    assert.deepEqual(rows, [{ email: "old.user@example.com", key: "owner", status: "ACTIVE" }]);
  });

  it("matches the Prisma schema, keeping the hand-written partial index", async () => {
    const diff = prismaCli(postgres.url, [
      "migrate",
      "diff",
      "--from-config-datasource",
      "--to-schema",
      "prisma/schema.prisma",
      "--script",
    ]);
    assert.match(diff, /empty migration/i);
    const { rowCount } = await client.query(
      "SELECT 1 FROM pg_indexes WHERE indexname = 'user_roles_tenant_wide_key'",
    );
    assert.equal(rowCount, 1);
    assert.ok((await readdir(path.join(API_ROOT, "prisma/migrations"))).length >= 3);
  });
});
