import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";

// Every inventory query filters by the `tenantId` of the authenticated session.

/** Serializable, so two requests cannot both take the last of something. */
export const serializable = <T>(work: (tx: Transaction) => Promise<T>) =>
  db().$transaction(work, { isolationLevel: "Serializable" });

/** A rule the request breaks, attached to the form field that caused it. */
export const refused = (field: string, message: string) =>
  HttpError.conflict(message, [{ path: `body.${field}`, message }]);

export async function findEquipment(tx: Transaction, tenantId: string, id: string) {
  const equipment = await tx.equipment.findFirst({ where: { id, tenantId } });
  // Another company's record is indistinguishable from one that does not exist.
  if (!equipment) throw HttpError.notFound("Equipment not found");
  return equipment;
}

/**
 * Held until commit. Confirming a booking takes this lock before it counts stock, and so must
 * anything that reduces stock, or the two could each act on what the other is about to change.
 * "NO KEY" leaves rows that merely reference the equipment free to be inserted. Callers naming
 * several take them in id order, so they cannot deadlock.
 */
export async function lockEquipment(tx: Transaction, tenantId: string, ids: string[]) {
  await tx.$queryRaw`SELECT "id" FROM "equipment"
    WHERE "tenant_id" = ${tenantId}::uuid AND "id" = ANY(${ids}::uuid[])
    ORDER BY "id" FOR NO KEY UPDATE`;
}

export const dateOnly = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

/** "" or undefined from a form, to a DATE value. Undefined leaves the column alone. */
export const toDate = (value: string | undefined) =>
  value === undefined ? undefined : value ? new Date(value) : null;
