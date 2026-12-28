-- CreateEnum
CREATE TYPE "TrackingType" AS ENUM ('SERIALIZED', 'BULK');

-- CreateEnum
CREATE TYPE "RatePeriod" AS ENUM ('HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "UnitStatus" AS ENUM ('AVAILABLE', 'RESERVED', 'RENTED', 'MAINTENANCE', 'DAMAGED', 'LOST', 'RETIRED');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('INITIAL', 'STOCK_IN', 'STOCK_OUT', 'CORRECTION');

-- CreateEnum
CREATE TYPE "MaintenanceType" AS ENUM ('REPAIR', 'SERVICE', 'INSPECTION', 'OTHER');

-- CreateEnum
CREATE TYPE "MaintenanceStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "equipment_categories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "parent_id" UUID,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "equipment_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "tracking_type" "TrackingType" NOT NULL,
    "description" TEXT,
    "brand" TEXT,
    "model" TEXT,
    "manufacturer" TEXT,
    "image_url" TEXT,
    "unit_of_measure" TEXT NOT NULL DEFAULT 'unit',
    "rental_rate" DECIMAL(12,2),
    "rate_period" "RatePeriod",
    "security_deposit" DECIMAL(12,2),
    "replacement_value" DECIMAL(12,2),
    "purchase_cost" DECIMAL(12,2),
    "min_stock_level" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_units" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "asset_number" TEXT NOT NULL,
    "serial_number" TEXT,
    "purchase_date" DATE,
    "purchase_cost" DECIMAL(12,2),
    "status" "UnitStatus" NOT NULL DEFAULT 'AVAILABLE',
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "equipment_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_stock" (
    "tenant_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "maintenance_quantity" INTEGER NOT NULL DEFAULT 0,
    "rented_quantity" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "branch_stock_pkey" PRIMARY KEY ("equipment_id","branch_id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "type" "MovementType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "unit_id" UUID,
    "branch_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "type" "MaintenanceType" NOT NULL,
    "status" "MaintenanceStatus" NOT NULL DEFAULT 'PENDING',
    "description" TEXT NOT NULL,
    "notes" TEXT,
    "reported_date" DATE NOT NULL,
    "start_date" DATE,
    "completion_date" DATE,
    "cost" DECIMAL(12,2),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "maintenance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "equipment_categories_tenant_id_parent_id_idx" ON "equipment_categories"("tenant_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_categories_tenant_id_id_key" ON "equipment_categories"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_categories_tenant_id_code_key" ON "equipment_categories"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "equipment_tenant_id_category_id_idx" ON "equipment"("tenant_id", "category_id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_tenant_id_id_key" ON "equipment"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_tenant_id_code_key" ON "equipment"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "equipment_units_tenant_id_equipment_id_idx" ON "equipment_units"("tenant_id", "equipment_id");

-- CreateIndex
CREATE INDEX "equipment_units_tenant_id_branch_id_idx" ON "equipment_units"("tenant_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_units_tenant_id_id_key" ON "equipment_units"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_units_tenant_id_equipment_id_id_key" ON "equipment_units"("tenant_id", "equipment_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_units_tenant_id_asset_number_key" ON "equipment_units"("tenant_id", "asset_number");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_units_equipment_id_serial_number_key" ON "equipment_units"("equipment_id", "serial_number");

-- CreateIndex
CREATE INDEX "branch_stock_tenant_id_branch_id_idx" ON "branch_stock"("tenant_id", "branch_id");

-- CreateIndex
CREATE INDEX "stock_movements_tenant_id_equipment_id_created_at_idx" ON "stock_movements"("tenant_id", "equipment_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_tenant_id_created_at_idx" ON "stock_movements"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "maintenance_tenant_id_status_idx" ON "maintenance"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "maintenance_tenant_id_equipment_id_idx" ON "maintenance"("tenant_id", "equipment_id");

-- AddForeignKey
ALTER TABLE "equipment_categories" ADD CONSTRAINT "equipment_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_categories" ADD CONSTRAINT "equipment_categories_tenant_id_parent_id_fkey" FOREIGN KEY ("tenant_id", "parent_id") REFERENCES "equipment_categories"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_tenant_id_category_id_fkey" FOREIGN KEY ("tenant_id", "category_id") REFERENCES "equipment_categories"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_units" ADD CONSTRAINT "equipment_units_tenant_id_equipment_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id") REFERENCES "equipment"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_units" ADD CONSTRAINT "equipment_units_tenant_id_branch_id_fkey" FOREIGN KEY ("tenant_id", "branch_id") REFERENCES "branches"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_stock" ADD CONSTRAINT "branch_stock_tenant_id_equipment_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id") REFERENCES "equipment"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_stock" ADD CONSTRAINT "branch_stock_tenant_id_branch_id_fkey" FOREIGN KEY ("tenant_id", "branch_id") REFERENCES "branches"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_tenant_id_equipment_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id") REFERENCES "equipment"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_tenant_id_branch_id_fkey" FOREIGN KEY ("tenant_id", "branch_id") REFERENCES "branches"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_tenant_id_created_by_id_fkey" FOREIGN KEY ("tenant_id", "created_by_id") REFERENCES "tenant_memberships"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance" ADD CONSTRAINT "maintenance_tenant_id_equipment_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id") REFERENCES "equipment"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance" ADD CONSTRAINT "maintenance_tenant_id_equipment_id_unit_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id", "unit_id") REFERENCES "equipment_units"("tenant_id", "equipment_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance" ADD CONSTRAINT "maintenance_tenant_id_branch_id_fkey" FOREIGN KEY ("tenant_id", "branch_id") REFERENCES "branches"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance" ADD CONSTRAINT "maintenance_tenant_id_created_by_id_fkey" FOREIGN KEY ("tenant_id", "created_by_id") REFERENCES "tenant_memberships"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand-written: stock can never go negative or promise more than a branch holds.
ALTER TABLE "branch_stock" ADD CONSTRAINT "branch_stock_quantities_valid"
  CHECK ("maintenance_quantity" >= 0 AND "rented_quantity" >= 0
    AND "maintenance_quantity" + "rented_quantity" <= "quantity");

-- Hand-written: one open maintenance record per unit.
CREATE UNIQUE INDEX "maintenance_open_unit_key" ON "maintenance"("unit_id")
WHERE "unit_id" IS NOT NULL AND "status" IN ('PENDING', 'IN_PROGRESS');

-- Hand-written: new permissions, granted to the built-in roles of existing companies.
INSERT INTO "permissions" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'equipment:read', 'View equipment and stock'),
  (gen_random_uuid(), 'equipment:manage', 'Create and edit equipment and categories'),
  (gen_random_uuid(), 'inventory:adjust', 'Adjust stock quantities'),
  (gen_random_uuid(), 'maintenance:manage', 'Create and update maintenance records')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("tenant_id", "role_id", "permission_id")
SELECT r."tenant_id", r."id", p."id" FROM "roles" r
JOIN "permissions" p ON p."key" IN ('equipment:read', 'equipment:manage', 'inventory:adjust', 'maintenance:manage')
WHERE r."key" IN ('owner', 'admin', 'manager')
   OR (r."key" = 'staff' AND p."key" = 'equipment:read')
ON CONFLICT DO NOTHING;
