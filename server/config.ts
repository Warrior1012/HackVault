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
  embedModel: env.GEMINI_EMBED_MODEL || 'gemini-embedding-2',
  textModel: env.GEMINI_TEXT_MODEL || 'gemini-3.8-flash',
  geminiFallbackTextModel: env.GEMINI_FALLBACK_TEXT_MODEL || 'gemini-3.5-flash',
  groqKey: env.GROQ_API_KEY || '',
  groqModel: env.GROQ_BIXU_MODEL || 'openai/gpt-oss-120b',
  groqBaseUrl: env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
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
