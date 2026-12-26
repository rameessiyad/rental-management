import "dotenv/config";
import { z } from "zod";

const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: "Must be a postgresql:// connection string",
});

// An empty value in a .env file means "not set".
const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    CORS_ORIGINS: z
      .string()
      .default("http://localhost:3000")
      .transform((value) => value.split(",").map((origin) => origin.trim()))
      .pipe(z.array(z.url({ protocol: /^https?$/ })).min(1)),
    DATABASE_URL: z.preprocess(emptyToUndefined, postgresUrl.optional()),
    DIRECT_URL: z.preprocess(emptyToUndefined, postgresUrl.optional()),
  })
  .refine((env) => env.NODE_ENV !== "production" || env.DATABASE_URL, {
    path: ["DATABASE_URL"],
    message: "Required when NODE_ENV=production",
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // The logger depends on this module, so report straight to stderr.
  console.error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}

export const env = parsed.data;
