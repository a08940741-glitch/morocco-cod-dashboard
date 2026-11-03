import { z } from "zod";

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  LOCAL_DATA_FILE: z.string().min(1).default("data/local-store.json"),
  SESSION_SECRET: z.string().min(32).refine((value) => !value.startsWith("replace-"), {
    message: "Set a real random session secret.",
  }),
  PUBLIC_APP_URL: z.union([z.url(), z.literal("")]).optional(),
  YOUCAN_CLIENT_ID: z.string().optional(),
  YOUCAN_CLIENT_SECRET: z.string().optional(),
  YOUCAN_TOKEN_ENCRYPTION_KEY: z.union([z.string().regex(/^[a-f0-9]{64}$/i), z.literal("")]).optional(),
}).superRefine((config, context) => {
  const credentials = [
    config.PUBLIC_APP_URL,
    config.YOUCAN_CLIENT_ID,
    config.YOUCAN_CLIENT_SECRET,
    config.YOUCAN_TOKEN_ENCRYPTION_KEY,
  ];
  const anyConfigured = credentials.some(Boolean);
  if (anyConfigured && credentials.some((value) => !value)) {
    context.addIssue({
      code: "custom",
      message: "Configure PUBLIC_APP_URL, YOUCAN_CLIENT_ID, YOUCAN_CLIENT_SECRET, and YOUCAN_TOKEN_ENCRYPTION_KEY together.",
    });
  }
  if (anyConfigured && config.PUBLIC_APP_URL) {
    if (new URL(config.PUBLIC_APP_URL).protocol !== "https:") {
      context.addIssue({
        code: "custom",
        path: ["PUBLIC_APP_URL"],
        message: "YouCan requires a public HTTPS callback URL.",
      });
    }
  }
});

export type AppConfig = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return configSchema.parse(env);
}

export function youCanIntegrationConfigured(config: AppConfig): boolean {
  return Boolean(
    config.PUBLIC_APP_URL
    && config.YOUCAN_CLIENT_ID
    && config.YOUCAN_CLIENT_SECRET
    && config.YOUCAN_TOKEN_ENCRYPTION_KEY,
  );
}
