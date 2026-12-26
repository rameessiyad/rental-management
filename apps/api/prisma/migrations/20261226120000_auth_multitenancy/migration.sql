-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- AlterTable
ALTER TABLE "roles" ADD COLUMN     "key" TEXT;

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "contact_phone" TEXT,
ADD COLUMN     "country" VARCHAR(2),
ADD COLUMN     "currency" VARCHAR(3);

-- CreateTable
CREATE TABLE "tenant_memberships" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tenant_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "active_tenant_id" UUID,
    "remember" BOOLEAN NOT NULL DEFAULT false,
    "user_agent" TEXT,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_types" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "business_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_business_types" (
    "tenant_id" UUID NOT NULL,
    "business_type_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_business_types_pkey" PRIMARY KEY ("tenant_id","business_type_id")
);

-- CreateIndex
CREATE INDEX "tenant_memberships_user_id_idx" ON "tenant_memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_memberships_tenant_id_id_key" ON "tenant_memberships"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_memberships_tenant_id_user_id_key" ON "tenant_memberships"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_active_tenant_id_user_id_idx" ON "sessions"("active_tenant_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_session_id_idx" ON "refresh_tokens"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "business_types_key_key" ON "business_types"("key");

-- CreateIndex
CREATE INDEX "tenant_business_types_business_type_id_idx" ON "tenant_business_types"("business_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_tenant_id_key_key" ON "roles"("tenant_id", "key");

-- AddForeignKey
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_active_tenant_id_user_id_fkey" FOREIGN KEY ("active_tenant_id", "user_id") REFERENCES "tenant_memberships"("tenant_id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_business_types" ADD CONSTRAINT "tenant_business_types_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_business_types" ADD CONSTRAINT "tenant_business_types_business_type_id_fkey" FOREIGN KEY ("business_type_id") REFERENCES "business_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: move from one user row per tenant to global users with memberships.
-- Existing rows are preserved. If the same address already exists under two tenants the
-- migration stops here (and rolls back) so the accounts can be merged deliberately.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "users" GROUP BY lower(btrim("email")) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Duplicate user emails across tenants: merge these accounts before migrating';
  END IF;
END $$;

UPDATE "users" SET "email" = lower(btrim("email")) WHERE "email" <> lower(btrim("email"));

INSERT INTO "tenant_memberships" ("id", "tenant_id", "user_id", "status", "created_at", "updated_at")
SELECT gen_random_uuid(), "tenant_id", "id", 'ACTIVE', "created_at", CURRENT_TIMESTAMP
FROM "users";

UPDATE "roles" SET "key" = lower("name")
WHERE "is_system" AND "name" IN ('Owner', 'Admin', 'Manager', 'Staff');

-- DropForeignKey
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_tenant_id_user_id_fkey";

-- DropForeignKey
ALTER TABLE "users" DROP CONSTRAINT "users_tenant_id_fkey";

-- DropIndex
DROP INDEX "users_email_idx";

-- DropIndex
DROP INDEX "users_tenant_id_email_key";

-- DropIndex
DROP INDEX "users_tenant_id_id_key";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "tenant_id";

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_tenant_id_user_id_fkey" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "tenant_memberships"("tenant_id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written: emails are compared case-insensitively by storing them lower-cased.
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email"));

-- Global catalogues. Add a business type by inserting a row in a later migration.
INSERT INTO "business_types" ("id", "key", "name", "description", "sort_order") VALUES
  (gen_random_uuid(), 'sound_lighting', 'Sound & Lighting Rental', 'PA systems, mixers, stage and event lighting', 10),
  (gen_random_uuid(), 'led_wall_event', 'LED Wall & Event Equipment', 'Video walls, staging, trussing and event gear', 20),
  (gen_random_uuid(), 'camera_photography', 'Camera & Photography Equipment', 'Cameras, lenses, grip and studio kit', 30),
  (gen_random_uuid(), 'construction', 'Construction Equipment', 'Scaffolding, mixers, compactors and site plant', 40),
  (gen_random_uuid(), 'generator_machinery', 'Generator & Machinery Rental', 'Generators, pumps, compressors and machinery', 50),
  (gen_random_uuid(), 'tools_industrial', 'Tools & Industrial Equipment', 'Power tools, lifting and workshop equipment', 60),
  (gen_random_uuid(), 'other', 'Other', 'Any other rental business', 1000);

INSERT INTO "permissions" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'tenant:read', 'View the company profile'),
  (gen_random_uuid(), 'tenant:update', 'Edit the company profile'),
  (gen_random_uuid(), 'branch:read', 'View branches'),
  (gen_random_uuid(), 'branch:manage', 'Create and edit branches'),
  (gen_random_uuid(), 'member:read', 'View team members'),
  (gen_random_uuid(), 'member:manage', 'Invite, suspend and remove team members'),
  (gen_random_uuid(), 'role:read', 'View roles and permissions'),
  (gen_random_uuid(), 'role:assign', 'Change the role of a team member')
ON CONFLICT ("key") DO NOTHING;
