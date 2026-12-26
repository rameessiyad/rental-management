import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

// Argon2id (the library default) with the OWASP recommended cost.
const options = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string) => hash(password, options);

// Verifying against this when there is no account keeps response times alike, so timing
// does not reveal which email addresses are registered.
const decoy = hashPassword(randomBytes(32).toString("base64url"));

export async function verifyPassword(passwordHash: string | null | undefined, password: string) {
  const matches = await verify(passwordHash ?? (await decoy), password);
  return Boolean(passwordHash) && matches;
}
