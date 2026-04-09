import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8787),
  DATABASE_URL: z.string().min(1),
  STRIPE_SECRET_KEY: z.string().min(1),
  STRIPE_WEBHOOK_SECRET: z.string().min(1),
  STRIPE_PRICE_ID_PRO_LIFETIME: z.string().min(1),
  APP_PUBLIC_BASE_URL: z.string().url(),
  LICENSE_SIGNING_KEY: z.string().min(32),
  LICENSE_SIGNING_KEY_VERSION: z.string().default('v1'),
  TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(3600),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX_ACTIVATE: z.coerce.number().int().positive().default(20),
  RATE_LIMIT_MAX_VERIFY: z.coerce.number().int().positive().default(90),
  ADMIN_API_KEY: z.string().optional(),
});

export type AppConfig = z.infer<typeof configSchema>;

export const config: AppConfig = configSchema.parse(process.env);
