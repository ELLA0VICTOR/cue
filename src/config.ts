import { IANAZone } from "luxon";
import { z } from "zod";

export const BRAND = { name: "Cue" } as const;

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => value === "" ? undefined : value, schema.optional());

export const hashSaltSchema = z.string().min(32);
export const databaseUrlSchema = z.url({ protocol: /^postgres(?:ql)?$/ });
export const webhookSecretSchema = z.string().regex(/^whsec_[A-Za-z0-9+/]+={0,2}$/)
  .refine((secret) => Buffer.from(secret.slice(6), "base64").length >= 16);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  BIND_HOST: z.string().min(1).default("0.0.0.0"),
  DATABASE_URL: optional(databaseUrlSchema),
  LINQ_API_KEY: optional(z.string().min(1)),
  LINQ_PHONE_NUMBER: optional(z.string().regex(/^\+[1-9]\d{6,14}$/)),
  LINQ_WEBHOOK_SECRET: optional(webhookSecretSchema),
  LINQ_DRY_RUN: z.stringbool({ truthy: ["true"], falsy: ["false"] }).default(false),
  LINQ_VERIFY_SIGNATURES: z.stringbool({ truthy: ["true"], falsy: ["false"] }).default(true),
  LLM_BASE_URL: optional(z.url({ protocol: /^https?$/ })),
  LLM_API_KEY: optional(z.string().min(1)),
  LLM_MODEL: optional(z.string().min(1)),
  LUXOR_API_KEY: z.string().trim().optional().transform((value) => value || undefined),
  SEND_SOFT_LIMIT: z.coerce.number().int().positive().default(90),
  MS_PROJECT_ID: optional(z.string().min(1)),
  MS_PROJECT_SLUG: optional(z.string().min(1)),
  MS_INGEST_KEY: optional(z.string().min(1)),
  HASH_SALT: optional(hashSaltSchema),
  TESTER_HANDLE_HASHES: z.string().default("").transform((value) =>
    value.split(",").map((hash) => hash.trim().toLowerCase()).filter(Boolean),
  ).pipe(z.array(z.string().regex(/^[0-9a-f]{64}$/))),
  PUBLIC_BASE_URL: optional(z.url({ protocol: /^https?$/ })),
  DEFAULT_TZ: z.string().refine(IANAZone.isValidZone, "Expected an IANA time zone")
    .default("America/New_York"),
}).superRefine((env, context) => {
  if (env.NODE_ENV !== "production") return;

  if (!env.LINQ_VERIFY_SIGNATURES) {
    context.addIssue({
      code: "custom",
      path: ["LINQ_VERIFY_SIGNATURES"],
      message: "Must be true in production",
    });
  }

  const required = ["DATABASE_URL", "HASH_SALT"] as const;
  for (const key of required) {
    if (!env[key]) {
      context.addIssue({ code: "custom", path: [key], message: "Required in production" });
    }
  }
  if (!env.LINQ_DRY_RUN) {
    for (const key of ["LINQ_API_KEY", "LINQ_WEBHOOK_SECRET", "LINQ_PHONE_NUMBER", "PUBLIC_BASE_URL"] as const) {
      if (!env[key]) context.addIssue({ code: "custom", path: [key], message: "Required for live sends" });
    }
    if (env.PUBLIC_BASE_URL && new URL(env.PUBLIC_BASE_URL).protocol !== "https:") {
      context.addIssue({ code: "custom", path: ["PUBLIC_BASE_URL"], message: "Use HTTPS for live webhooks" });
    }
  }
});

export function parseConfig(env: NodeJS.ProcessEnv) {
  const result = envSchema.safeParse(env);
  if (result.success) return result.data;

  const issues = result.error.issues.map(({ path, code, message }) =>
    `${path.join(".")} (${code === "custom" ? message : "invalid value"})`,
  );
  throw new Error(`Invalid environment configuration: ${issues.join(", ")}`);
}

export type Config = ReturnType<typeof parseConfig>;
