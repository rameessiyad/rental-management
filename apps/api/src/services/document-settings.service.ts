import type { DocumentSettings, DocumentSettingsData } from "@rental/shared";
import { db, type Transaction } from "../lib/prisma";
import type { TenantContext } from "./context.service";

/** A company that has never saved any gets the column defaults. */
export async function readSettings(tx: Transaction, tenantId: string): Promise<DocumentSettings> {
  const row = await tx.documentSettings.findUnique({ where: { tenantId } });
  return {
    taxName: row?.taxName ?? "Tax",
    taxRate: row?.taxRate.toString() ?? "0",
    taxRegistrationNumber: row?.taxRegistrationNumber ?? "",
    quotationValidityDays: row?.quotationValidityDays ?? 15,
    quotationTerms: row?.quotationTerms ?? "",
    rentalTerms: row?.rentalTerms ?? "",
    logo: row?.logo ?? "",
  };
}

export const getSettings = ({ id }: TenantContext) => readSettings(db(), id);

export async function updateSettings(
  { id: tenantId }: TenantContext,
  { quotationValidityDays, ...data }: DocumentSettingsData,
) {
  const values = { ...data, quotationValidityDays: Number(quotationValidityDays) };
  await db().documentSettings.upsert({
    where: { tenantId },
    create: { tenantId, ...values },
    update: values,
  });
  return readSettings(db(), tenantId);
}
