-- CreateEnum
CREATE TYPE "DispatchStatus" AS ENUM ('DISPATCHED', 'ACKNOWLEDGED');

-- CreateEnum
CREATE TYPE "ReturnStatus" AS ENUM ('RECEIVED', 'INSPECTED');

-- CreateEnum
CREATE TYPE "ReturnCondition" AS ENUM ('GOOD', 'DAMAGED', 'MISSING_PARTS', 'MAINTENANCE', 'MISSING');

-- CreateEnum
CREATE TYPE "MissingResolution" AS ENUM ('OPEN', 'RECOVERED', 'WRITTEN_OFF');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MovementType" ADD VALUE 'DISPATCH';
ALTER TYPE "MovementType" ADD VALUE 'RETURN';
ALTER TYPE "MovementType" ADD VALUE 'WRITE_OFF';

-- AlterTable
ALTER TABLE "rental_order_items" ADD COLUMN     "dispatched_quantity" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "returned_quantity" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "settled_quantity" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "dispatch_number_next" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "return_number_next" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "dispatches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "status" "DispatchStatus" NOT NULL DEFAULT 'DISPATCHED',
    "dispatched_at" TIMESTAMPTZ(3) NOT NULL,
    "prepared_by_id" UUID NOT NULL,
    "dispatched_by" TEXT NOT NULL,
    "received_by" TEXT,
    "acknowledged_at" TIMESTAMPTZ(3),
    "notes" TEXT,
    "internal_remarks" TEXT,
    "delivery_instructions" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "dispatches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispatch_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "dispatch_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "condition" TEXT NOT NULL,
    "accessories" TEXT,
    "remarks" TEXT,

    CONSTRAINT "dispatch_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispatch_units" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "dispatch_item_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "asset_number" TEXT NOT NULL,
    "serial_number" TEXT,
    "return_item_id" UUID,
    "settled_at" TIMESTAMPTZ(3),

    CONSTRAINT "dispatch_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_returns" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "status" "ReturnStatus" NOT NULL DEFAULT 'RECEIVED',
    "returned_at" TIMESTAMPTZ(3) NOT NULL,
    "returned_by" TEXT,
    "notes" TEXT,
    "received_by_id" UUID NOT NULL,
    "inspected_by_id" UUID,
    "inspected_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "equipment_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_return_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "return_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "ordered_quantity" INTEGER NOT NULL,
    "dispatched_quantity" INTEGER NOT NULL,
    "previously_returned" INTEGER NOT NULL,

    CONSTRAINT "equipment_return_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "return_inspections" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "return_item_id" UUID NOT NULL,
    "unit_id" UUID,
    "condition" "ReturnCondition" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "remarks" TEXT,
    "missing_accessories" TEXT,
    "maintenance_id" UUID,
    "resolution" "MissingResolution",
    "open_quantity" INTEGER NOT NULL DEFAULT 0,
    "repair_cost" DECIMAL(12,2),
    "replacement_cost" DECIMAL(12,2),
    "potential_charge" DECIMAL(12,2),
    "internal_remarks" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "return_inspections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dispatches_tenant_id_order_id_idx" ON "dispatches"("tenant_id", "order_id");

-- CreateIndex
CREATE INDEX "dispatches_tenant_id_dispatched_at_idx" ON "dispatches"("tenant_id", "dispatched_at");

-- CreateIndex
CREATE UNIQUE INDEX "dispatches_tenant_id_id_key" ON "dispatches"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "dispatches_tenant_id_number_key" ON "dispatches"("tenant_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "dispatch_items_tenant_id_equipment_id_id_key" ON "dispatch_items"("tenant_id", "equipment_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "dispatch_items_dispatch_id_equipment_id_key" ON "dispatch_items"("dispatch_id", "equipment_id");

-- CreateIndex
CREATE INDEX "dispatch_units_tenant_id_unit_id_idx" ON "dispatch_units"("tenant_id", "unit_id");

-- CreateIndex
CREATE INDEX "dispatch_units_return_item_id_idx" ON "dispatch_units"("return_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "dispatch_units_dispatch_item_id_unit_id_key" ON "dispatch_units"("dispatch_item_id", "unit_id");

-- CreateIndex
CREATE INDEX "equipment_returns_tenant_id_order_id_idx" ON "equipment_returns"("tenant_id", "order_id");

-- CreateIndex
CREATE INDEX "equipment_returns_tenant_id_returned_at_idx" ON "equipment_returns"("tenant_id", "returned_at");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_returns_tenant_id_id_key" ON "equipment_returns"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_returns_tenant_id_number_key" ON "equipment_returns"("tenant_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_return_items_tenant_id_id_key" ON "equipment_return_items"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_return_items_return_id_equipment_id_key" ON "equipment_return_items"("return_id", "equipment_id");

-- CreateIndex
CREATE INDEX "return_inspections_tenant_id_condition_created_at_idx" ON "return_inspections"("tenant_id", "condition", "created_at");

-- CreateIndex
CREATE INDEX "return_inspections_return_item_id_idx" ON "return_inspections"("return_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "return_inspections_tenant_id_id_key" ON "return_inspections"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_tenant_id_id_key" ON "maintenance"("tenant_id", "id");

-- AddForeignKey
ALTER TABLE "dispatches" ADD CONSTRAINT "dispatches_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "rental_orders"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatches" ADD CONSTRAINT "dispatches_tenant_id_branch_id_fkey" FOREIGN KEY ("tenant_id", "branch_id") REFERENCES "branches"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatches" ADD CONSTRAINT "dispatches_tenant_id_prepared_by_id_fkey" FOREIGN KEY ("tenant_id", "prepared_by_id") REFERENCES "tenant_memberships"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_items" ADD CONSTRAINT "dispatch_items_tenant_id_dispatch_id_fkey" FOREIGN KEY ("tenant_id", "dispatch_id") REFERENCES "dispatches"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_items" ADD CONSTRAINT "dispatch_items_tenant_id_equipment_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id") REFERENCES "equipment"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_units" ADD CONSTRAINT "dispatch_units_tenant_id_equipment_id_dispatch_item_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id", "dispatch_item_id") REFERENCES "dispatch_items"("tenant_id", "equipment_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_units" ADD CONSTRAINT "dispatch_units_tenant_id_equipment_id_unit_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id", "unit_id") REFERENCES "equipment_units"("tenant_id", "equipment_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_units" ADD CONSTRAINT "dispatch_units_return_item_id_fkey" FOREIGN KEY ("return_item_id") REFERENCES "equipment_return_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_returns" ADD CONSTRAINT "equipment_returns_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "rental_orders"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_returns" ADD CONSTRAINT "equipment_returns_tenant_id_branch_id_fkey" FOREIGN KEY ("tenant_id", "branch_id") REFERENCES "branches"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_returns" ADD CONSTRAINT "equipment_returns_tenant_id_received_by_id_fkey" FOREIGN KEY ("tenant_id", "received_by_id") REFERENCES "tenant_memberships"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_returns" ADD CONSTRAINT "equipment_returns_tenant_id_inspected_by_id_fkey" FOREIGN KEY ("tenant_id", "inspected_by_id") REFERENCES "tenant_memberships"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_return_items" ADD CONSTRAINT "equipment_return_items_tenant_id_return_id_fkey" FOREIGN KEY ("tenant_id", "return_id") REFERENCES "equipment_returns"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_return_items" ADD CONSTRAINT "equipment_return_items_tenant_id_equipment_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id") REFERENCES "equipment"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_inspections" ADD CONSTRAINT "return_inspections_tenant_id_return_item_id_fkey" FOREIGN KEY ("tenant_id", "return_item_id") REFERENCES "equipment_return_items"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_inspections" ADD CONSTRAINT "return_inspections_tenant_id_maintenance_id_fkey" FOREIGN KEY ("tenant_id", "maintenance_id") REFERENCES "maintenance"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand-written: progress can never run ahead of itself, and a unit is out at most once.
ALTER TABLE "rental_order_items" ADD CONSTRAINT "rental_order_items_progress_valid" CHECK (
  "settled_quantity" >= 0 AND "settled_quantity" <= "returned_quantity"
  AND "returned_quantity" <= "dispatched_quantity" AND "dispatched_quantity" <= "quantity");
CREATE UNIQUE INDEX "dispatch_units_one_out" ON "dispatch_units" ("unit_id") WHERE "settled_at" IS NULL;

-- Hand-written: new permissions, granted to the built-in roles of existing companies.
INSERT INTO "permissions" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'dispatch:read', 'View dispatches'),
  (gen_random_uuid(), 'dispatch:manage', 'Hand equipment over'),
  (gen_random_uuid(), 'return:read', 'View returns'),
  (gen_random_uuid(), 'return:manage', 'Receive and inspect returns')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("tenant_id", "role_id", "permission_id")
SELECT r."tenant_id", r."id", p."id" FROM "roles" r
JOIN "permissions" p ON p."key" IN ('dispatch:read', 'dispatch:manage', 'return:read', 'return:manage')
WHERE r."key" IN ('owner', 'admin', 'manager', 'staff')
ON CONFLICT DO NOTHING;
