import { randomBytes } from "node:crypto";
import "dotenv/config";
import { z } from "zod";

const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: "Must be a postgresql:// connection string",
});

// An empty value in a .env file means "not set".
const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(emptyToUndefined, schema.optional());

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
    DATABASE_URL: optional(postgresUrl),
    DIRECT_URL: optional(postgresUrl),

    /** Signs access tokens. Generate with `openssl rand -base64 48`. */
    JWT_ACCESS_SECRET: optional(z.string().min(32, "Use at least 32 characters")),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    /** Public web address, used in links sent by email. */
    APP_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:3000"),
    SMTP_URL: optional(z.url({ protocol: /^smtps?$/ })),
    MAIL_FROM: z.string().default("Rental <no-reply@localhost>"),
    /** Express "trust proxy": which proxies may set X-Forwarded-For. */
    TRUST_PROXY: z
      .string()
      .default("loopback")
      .transform((value) => (/^\d+$/.test(value) ? Number(value) : value)),
    /** Attempts per IP address per 15 minutes on sign-in style endpoints. */
    AUTH_RATE_LIMIT: z.coerce.number().int().min(1).default(30),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV !== "production") return;
    for (const key of ["DATABASE_URL", "JWT_ACCESS_SECRET", "SMTP_URL"] as const) {
      if (!env[key]) {
        context.addIssue({ code: "custom", path: [key], message: "Required in production" });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // The logger depends on this module, so report straight to stderr.
  console.error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  // Outside production a missing secret is replaced per process: access tokens stop working
  // after a restart and browsers silently obtain new ones with their refresh token.
  JWT_ACCESS_SECRET: parsed.data.JWT_ACCESS_SECRET ?? randomBytes(48).toString("base64url"),
};
