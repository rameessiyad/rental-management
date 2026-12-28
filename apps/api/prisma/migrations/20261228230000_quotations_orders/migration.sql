-- CreateEnum
CREATE TYPE "QuotationStatus" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CONVERTED');

-- CreateEnum
CREATE TYPE "RentalOrderStatus" AS ENUM ('CONFIRMED', 'READY_FOR_DISPATCH', 'PARTIALLY_DISPATCHED', 'DISPATCHED', 'PARTIALLY_RETURNED', 'COMPLETED', 'CANCELLED');

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "order_number_next" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "quotation_number_next" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "document_settings" (
    "tenant_id" UUID NOT NULL,
    "tax_name" TEXT NOT NULL DEFAULT 'Tax',
    "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "tax_registration_number" TEXT NOT NULL DEFAULT '',
    "quotation_validity_days" INTEGER NOT NULL DEFAULT 15,
    "quotation_terms" TEXT NOT NULL DEFAULT '',
    "rental_terms" TEXT NOT NULL DEFAULT '',
    "logo" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "document_settings_pkey" PRIMARY KEY ("tenant_id")
);

-- CreateTable
CREATE TABLE "quotations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "start_at" TIMESTAMPTZ(3) NOT NULL,
    "end_at" TIMESTAMPTZ(3) NOT NULL,
    "charges" JSONB NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "item_discount" DECIMAL(14,2) NOT NULL,
    "discount" DECIMAL(14,2) NOT NULL,
    "charges_total" DECIMAL(14,2) NOT NULL,
    "tax_name" TEXT NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL,
    "tax_amount" DECIMAL(14,2) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "security_deposit" DECIMAL(14,2) NOT NULL,
    "grand_total" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "terms" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "QuotationStatus" NOT NULL DEFAULT 'DRAFT',
    "quotation_date" DATE NOT NULL,
    "valid_until" DATE NOT NULL,
    "booking_id" UUID,

    CONSTRAINT "quotations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "quotation_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "quantity" INTEGER NOT NULL,
    "rate" DECIMAL(12,2) NOT NULL,
    "rate_period" "RatePeriod" NOT NULL,
    "rate_units" INTEGER NOT NULL,
    "gross" DECIMAL(14,2) NOT NULL,
    "discount" DECIMAL(14,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "quotation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_status_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "quotation_id" UUID NOT NULL,
    "to_status" "QuotationStatus" NOT NULL,
    "changed_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotation_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rental_orders" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "start_at" TIMESTAMPTZ(3) NOT NULL,
    "end_at" TIMESTAMPTZ(3) NOT NULL,
    "charges" JSONB NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "item_discount" DECIMAL(14,2) NOT NULL,
    "discount" DECIMAL(14,2) NOT NULL,
    "charges_total" DECIMAL(14,2) NOT NULL,
    "tax_name" TEXT NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL,
    "tax_amount" DECIMAL(14,2) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "security_deposit" DECIMAL(14,2) NOT NULL,
    "grand_total" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "terms" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "RentalOrderStatus" NOT NULL DEFAULT 'CONFIRMED',
    "booking_id" UUID NOT NULL,
    "quotation_id" UUID,

    CONSTRAINT "rental_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rental_order_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "quantity" INTEGER NOT NULL,
    "rate" DECIMAL(12,2) NOT NULL,
    "rate_period" "RatePeriod" NOT NULL,
    "rate_units" INTEGER NOT NULL,
    "gross" DECIMAL(14,2) NOT NULL,
    "discount" DECIMAL(14,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "rental_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rental_order_status_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "to_status" "RentalOrderStatus" NOT NULL,
    "changed_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rental_order_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "quotations_tenant_id_branch_id_status_idx" ON "quotations"("tenant_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "quotations_tenant_id_customer_id_idx" ON "quotations"("tenant_id", "customer_id");

-- CreateIndex
CREATE INDEX "quotations_tenant_id_created_at_idx" ON "quotations"("tenant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "quotations_tenant_id_id_key" ON "quotations"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "quotations_tenant_id_number_key" ON "quotations"("tenant_id", "number");

-- CreateIndex
CREATE INDEX "quotation_items_tenant_id_equipment_id_idx" ON "quotation_items"("tenant_id", "equipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "quotation_items_quotation_id_equipment_id_key" ON "quotation_items"("quotation_id", "equipment_id");

-- CreateIndex
CREATE INDEX "quotation_status_history_tenant_id_quotation_id_idx" ON "quotation_status_history"("tenant_id", "quotation_id");

-- CreateIndex
CREATE INDEX "rental_orders_tenant_id_branch_id_status_idx" ON "rental_orders"("tenant_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "rental_orders_tenant_id_customer_id_idx" ON "rental_orders"("tenant_id", "customer_id");

-- CreateIndex
CREATE INDEX "rental_orders_tenant_id_created_at_idx" ON "rental_orders"("tenant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "rental_orders_tenant_id_booking_id_key" ON "rental_orders"("tenant_id", "booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "rental_orders_tenant_id_quotation_id_key" ON "rental_orders"("tenant_id", "quotation_id");

-- CreateIndex
CREATE UNIQUE INDEX "rental_orders_tenant_id_id_key" ON "rental_orders"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "rental_orders_tenant_id_number_key" ON "rental_orders"("tenant_id", "number");

-- CreateIndex
CREATE INDEX "rental_order_items_tenant_id_equipment_id_idx" ON "rental_order_items"("tenant_id", "equipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "rental_order_items_order_id_equipment_id_key" ON "rental_order_items"("order_id", "equipment_id");

-- CreateIndex
CREATE INDEX "rental_order_status_history_tenant_id_order_id_idx" ON "rental_order_status_history"("tenant_id", "order_id");

-- AddForeignKey
ALTER TABLE "document_settings" ADD CONSTRAINT "document_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_tenant_id_branch_id_fkey" FOREIGN KEY ("tenant_id", "branch_id") REFERENCES "branches"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_tenant_id_customer_id_fkey" FOREIGN KEY ("tenant_id", "customer_id") REFERENCES "customers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_tenant_id_created_by_id_fkey" FOREIGN KEY ("tenant_id", "created_by_id") REFERENCES "tenant_memberships"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_tenant_id_booking_id_fkey" FOREIGN KEY ("tenant_id", "booking_id") REFERENCES "bookings"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_tenant_id_quotation_id_fkey" FOREIGN KEY ("tenant_id", "quotation_id") REFERENCES "quotations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_tenant_id_equipment_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id") REFERENCES "equipment"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_status_history" ADD CONSTRAINT "quotation_status_history_tenant_id_quotation_id_fkey" FOREIGN KEY ("tenant_id", "quotation_id") REFERENCES "quotations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_orders" ADD CONSTRAINT "rental_orders_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_orders" ADD CONSTRAINT "rental_orders_tenant_id_branch_id_fkey" FOREIGN KEY ("tenant_id", "branch_id") REFERENCES "branches"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_orders" ADD CONSTRAINT "rental_orders_tenant_id_customer_id_fkey" FOREIGN KEY ("tenant_id", "customer_id") REFERENCES "customers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_orders" ADD CONSTRAINT "rental_orders_tenant_id_created_by_id_fkey" FOREIGN KEY ("tenant_id", "created_by_id") REFERENCES "tenant_memberships"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_orders" ADD CONSTRAINT "rental_orders_tenant_id_booking_id_fkey" FOREIGN KEY ("tenant_id", "booking_id") REFERENCES "bookings"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_orders" ADD CONSTRAINT "rental_orders_tenant_id_quotation_id_fkey" FOREIGN KEY ("tenant_id", "quotation_id") REFERENCES "quotations"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_order_items" ADD CONSTRAINT "rental_order_items_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "rental_orders"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_order_items" ADD CONSTRAINT "rental_order_items_tenant_id_equipment_id_fkey" FOREIGN KEY ("tenant_id", "equipment_id") REFERENCES "equipment"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_order_status_history" ADD CONSTRAINT "rental_order_status_history_tenant_id_order_id_fkey" FOREIGN KEY ("tenant_id", "order_id") REFERENCES "rental_orders"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: amounts are never negative.
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_amounts_valid" CHECK (
  "end_at" > "start_at" AND "discount" >= 0 AND "security_deposit" >= 0 AND "total" >= 0);
ALTER TABLE "rental_orders" ADD CONSTRAINT "rental_orders_amounts_valid" CHECK (
  "end_at" > "start_at" AND "discount" >= 0 AND "security_deposit" >= 0 AND "total" >= 0);
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_valid" CHECK ("quantity" > 0 AND "amount" >= 0);
ALTER TABLE "rental_order_items" ADD CONSTRAINT "rental_order_items_valid" CHECK ("quantity" > 0 AND "amount" >= 0);

-- Hand-written: new permissions, granted to the built-in roles of existing companies.
INSERT INTO "permissions" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'quotation:read', 'View quotations'),
  (gen_random_uuid(), 'quotation:manage', 'Create, edit and send quotations'),
  (gen_random_uuid(), 'quotation:approve', 'Accept, reject and convert quotations'),
  (gen_random_uuid(), 'order:read', 'View rental orders'),
  (gen_random_uuid(), 'order:manage', 'Create and cancel rental orders')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("tenant_id", "role_id", "permission_id")
SELECT r."tenant_id", r."id", p."id" FROM "roles" r
JOIN "permissions" p ON (
  (r."key" IN ('owner', 'admin', 'manager') AND p."key" IN
    ('quotation:read', 'quotation:manage', 'quotation:approve', 'order:read', 'order:manage'))
  OR (r."key" = 'staff' AND p."key" IN ('quotation:read', 'quotation:manage', 'order:read'))
)
ON CONFLICT DO NOTHING;
