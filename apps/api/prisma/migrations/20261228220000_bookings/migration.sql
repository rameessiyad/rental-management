-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('DRAFT', 'PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED');

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "booking_hold_hours" INTEGER NOT NULL DEFAULT 24,
ADD COLUMN     "booking_number_next" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'DRAFT',
    "start_at" TIMESTAMPTZ(3) NOT NULL,
    "end_at" TIMESTAMPTZ(3) NOT NULL,
    "hold_expires_at" TIMESTAMPTZ(3),
    "notes" TEXT,
    "internal_remarks" TEXT,
    "total_amount" DECIMAL(14,2) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "rate" DECIMAL(12,2),
    "rate_period" "RatePeriod",
    "amount" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "booking_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_allocations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "booking_item_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "chosen" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "booking_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_status_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "from_status" "BookingStatus",
    "to_status" "BookingStatus" NOT NULL,
    "changed_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bookings_tenant_id_branch_id_status_start_at_end_at_idx" ON "bookings"("tenant_id", "branch_id", "status", "start_at", "end_at");

-- CreateIndex
CREATE INDEX "bookings_tenant_id_customer_id_idx" ON "bookings"("tenant_id", "customer_id");

-- CreateIndex
CREATE INDEX "bookings_tenant_id_created_at_idx" ON "bookings"("tenant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_tenant_id_id_key" ON "bookings"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_tenant_id_number_key" ON "bookings"("tenant_id", "number");

-- CreateIndex
CREATE INDEX "booking_items_tenant_id_equipment_id_idx" ON "booking_items"("tenant_id", "equipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_items_tenant_id_equipment_id_id_key" ON "booking_items"("tenant_id", "equipment_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_items_booking_id_equipment_id_key" ON "booking_items"("booking_id", "equipment_id");

-- CreateIndex
CREATE INDEX "booking_allocations_tenant_id_unit_id_idx" ON "booking_allocations"("tenant_id", "unit_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_allocations_booking_item_id_unit_id_key" ON "booking_allocations"("booking_item_id", "unit_id");

-- CreateIndex
CREATE INDEX "booking_status_history_tenant_id_booking_id_idx" ON "booking_status_history"("tenant_id", "booking_id");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_branch_id_fkey" FOREIGN KEY ("tenant_id", "branch_id") REFERENCES "branches"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_customer_id_fkey" FOREIGN KEY ("tenant_id", "customer_id") REFERENCES "customers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_created_by_id_fkey" FOREIGN KEY ("tenant_id", "created_by_id") REFERENCES "tenant_memberships"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_tenant_id_booking_id_fkey" FOREIGN KEY ("tenant_id", "booking_id") REFERENCES "bookings"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_tenant_id_equipment_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id") REFERENCES "equipment"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_allocations" ADD CONSTRAINT "booking_allocations_tenant_id_equipment_id_booking_item_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id", "booking_item_id") REFERENCES "booking_items"("tenant_id", "equipment_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_allocations" ADD CONSTRAINT "booking_allocations_tenant_id_equipment_id_unit_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id", "unit_id") REFERENCES "equipment_units"("tenant_id", "equipment_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_tenant_id_booking_id_fkey" FOREIGN KEY ("tenant_id", "booking_id") REFERENCES "bookings"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_tenant_id_changed_by_id_fkey" FOREIGN KEY ("tenant_id", "changed_by_id") REFERENCES "tenant_memberships"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand-written: a booking always covers some time, and every line asks for something.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_period_valid" CHECK ("end_at" > "start_at");
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_quantity_positive" CHECK ("quantity" > 0);

-- Hand-written: new permissions, granted to the built-in roles of existing companies.
INSERT INTO "permissions" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'booking:read', 'View bookings and availability'),
  (gen_random_uuid(), 'booking:manage', 'Create, confirm and cancel bookings')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("tenant_id", "role_id", "permission_id")
SELECT r."tenant_id", r."id", p."id" FROM "roles" r
JOIN "permissions" p ON p."key" IN ('booking:read', 'booking:manage')
WHERE r."key" IN ('owner', 'admin', 'manager', 'staff')
ON CONFLICT DO NOTHING;
