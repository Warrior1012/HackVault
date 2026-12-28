import 'dotenv/config';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

const env = process.env;
export const config = {
  port: Number(env.PORT ?? 8080),
  databaseUrl: env.DATABASE_URL || '',
  corsOrigins: (env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:8080').split(',').map((x) => x.trim()).filter(Boolean),
  dataDir: env.DATA_DIR || path.resolve('data'),
  geminiKey: env.GEMINI_API_KEY || '',
  geminiBaseUrl: env.GEMINI_BASE_URL || undefined, // only for tests or a proxy
  // Fixed to the Gemini Embedding 2 model with a published Free Tier.
  embedModel: 'gemini-embedding-2',
  textModel: env.GEMINI_TEXT_MODEL === 'gemini-3.8-flash' ? env.GEMINI_TEXT_MODEL : 'gemini-3.8-flash',
  // Only allow models that have a published Gemini API Free Tier.
  geminiFallbackTextModel: env.GEMINI_FALLBACK_TEXT_MODEL === 'gemini-3.5-flash-lite'
    ? env.GEMINI_FALLBACK_TEXT_MODEL : 'gemini-3.5-flash-lite',
  groqKey: env.GROQ_API_KEY || '',
  // Fixed to the GPT-OSS 120B model available under Groq's Free-plan limits.
  groqModel: 'openai/gpt-oss-120b',
  groqBaseUrl: env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
  openRouterKey: env.OPENROUTER_API_KEY || '',
  // Never allow a paid OpenRouter route: :free is mandatory.
  openRouterModel: 'openai/gpt-oss-120b:free',
  openRouterBaseUrl: env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
  bixuProviderOrder: (env.BIXU_PROVIDER_ORDER || 'gemini,groq,openrouter')
    .split(',').map((provider) => provider.trim().toLowerCase()).filter(Boolean),
  firebase: env.FIREBASE_PROJECT_ID && env.FIREBASE_API_KEY
    ? { projectId: env.FIREBASE_PROJECT_ID, apiKey: env.FIREBASE_API_KEY,
        authDomain: env.FIREBASE_AUTH_DOMAIN || `${env.FIREBASE_PROJECT_ID}.firebaseapp.com`, appId: env.FIREBASE_APP_ID }
    : undefined,
};

export function sessionSecret(): Uint8Array {
  if (env.SESSION_SECRET) return new TextEncoder().encode(env.SESSION_SECRET);
  mkdirSync(config.dataDir, { recursive: true });
  const file = path.join(config.dataDir, 'session.secret');
  try { return readFileSync(file); } catch {
    const s = randomBytes(32); writeFileSync(file, s, { mode: 0o600 }); return s;
  }
}
