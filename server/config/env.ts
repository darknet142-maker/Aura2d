import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_ORIGIN: z.string().default('http://localhost:3000'),
  HMAC_PLAYBACK_SECRET: z.string().optional(),
  PAYMENT_WEBHOOK_SECRET: z.string().optional(),
  SUPABASE_URL: z.string().optional(),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  VITE_SUPABASE_URL: z.string().optional(),
  VITE_SUPABASE_ANON_KEY: z.string().optional(),
  PAYMENT_PROVIDER: z
    .enum(['SANDBOX', 'SINGPAY', 'AIRTEL_MONEY', 'MOOV_MONEY'])
    .default('SANDBOX'),
  STORAGE_ROOT: z.string().default('./data/media'),
});

export interface ServerEnv {
  nodeEnv: 'development' | 'test' | 'production';
  isProduction: boolean;
  port: number;
  allowedOrigins: string[];
  hmacPlaybackSecret: string;
  paymentWebhookSecret: string;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  supabaseServiceRoleKey: string | null;
  paymentProvider: 'SANDBOX' | 'SINGPAY' | 'AIRTEL_MONEY' | 'MOOV_MONEY';
  storageRoot: string;
}

function isPlaceholder(val: string | undefined): boolean {
  if (!val || !val.trim()) return true;
  return (
    val.includes('VOTRE_') ||
    val.includes('MY_') ||
    val.startsWith('change-me')
  );
}

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Configuration environnement serveur invalide : ${parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`
    );
  }

  const raw = parsed.data;
  const isProduction = raw.NODE_ENV === 'production';

  const playbackSecret = raw.HMAC_PLAYBACK_SECRET?.trim();
  const webhookSecret = raw.PAYMENT_WEBHOOK_SECRET?.trim();

  if (isProduction) {
    if (!playbackSecret || playbackSecret.length < 32 || isPlaceholder(playbackSecret)) {
      throw new Error(
        'FATAL SECURITY: HMAC_PLAYBACK_SECRET (>= 32 caractères) obligatoire en production.'
      );
    }
    if (!webhookSecret || webhookSecret.length < 32 || isPlaceholder(webhookSecret)) {
      throw new Error(
        'FATAL SECURITY: PAYMENT_WEBHOOK_SECRET (>= 32 caractères) obligatoire en production.'
      );
    }
    if (raw.PAYMENT_PROVIDER === 'SANDBOX') {
      throw new Error(
        'FATAL SECURITY: PAYMENT_PROVIDER=SANDBOX est interdit en production.'
      );
    }
  }

  const resolvedSupabaseUrl = !isPlaceholder(raw.SUPABASE_URL)
    ? raw.SUPABASE_URL!.trim()
    : !isPlaceholder(raw.VITE_SUPABASE_URL)
      ? raw.VITE_SUPABASE_URL!.trim()
      : null;

  const resolvedSupabaseAnon = !isPlaceholder(raw.SUPABASE_ANON_KEY)
    ? raw.SUPABASE_ANON_KEY!.trim()
    : !isPlaceholder(raw.VITE_SUPABASE_ANON_KEY)
      ? raw.VITE_SUPABASE_ANON_KEY!.trim()
      : null;

  const resolvedServiceRole = !isPlaceholder(raw.SUPABASE_SERVICE_ROLE_KEY)
    ? raw.SUPABASE_SERVICE_ROLE_KEY!.trim()
    : null;

  const allowedOrigins = raw.APP_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (!isProduction) {
    for (const devOrigin of [`http://localhost:${raw.PORT}`, `http://127.0.0.1:${raw.PORT}`]) {
      if (!allowedOrigins.includes(devOrigin)) {
        allowedOrigins.push(devOrigin);
      }
    }
  }

  for (const vercelHost of [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) {
    if (vercelHost && vercelHost.trim()) {
      const origin = vercelHost.startsWith('http')
        ? vercelHost.trim()
        : `https://${vercelHost.trim()}`;
      if (!allowedOrigins.includes(origin)) {
        allowedOrigins.push(origin);
      }
    }
  }

  const isVercelRuntime = Boolean(process.env.VERCEL);
  const resolvedStorageRoot =
    isVercelRuntime && !process.env.STORAGE_ROOT
      ? '/tmp/drop-media'
      : path.resolve(process.cwd(), raw.STORAGE_ROOT);

  cachedEnv = {
    nodeEnv: raw.NODE_ENV,
    isProduction,
    port: raw.PORT,
    allowedOrigins: allowedOrigins.length > 0 ? allowedOrigins : ['http://localhost:3000'],
    // En dev/test uniquement : secret aléatoire par session si non fourni (jamais hardcodé)
    hmacPlaybackSecret:
      playbackSecret && !isPlaceholder(playbackSecret)
        ? playbackSecret
        : crypto.randomBytes(32).toString('hex'),
    paymentWebhookSecret:
      webhookSecret && !isPlaceholder(webhookSecret)
        ? webhookSecret
        : crypto.randomBytes(32).toString('hex'),
    supabaseUrl: resolvedSupabaseUrl,
    supabaseAnonKey: resolvedSupabaseAnon,
    supabaseServiceRoleKey: resolvedServiceRole,
    paymentProvider: raw.PAYMENT_PROVIDER,
    storageRoot: resolvedStorageRoot,
  };

  return cachedEnv;
}

export function resetServerEnvForTests(): void {
  cachedEnv = null;
}
