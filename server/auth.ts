import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { SignJWT, jwtVerify } from 'jose';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { config, sessionSecret } from './config';
import { credentialsSchema } from '../shared/schemas';
import type { Db } from './db';
import { HttpError } from './errors';

const derive = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
const hashPassword = async (p: string) => { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await derive(p, salt, 64)).toString('hex')}`; };
async function checkPassword(p: string, stored: string) {
  const [salt, key] = stored.split(':');
  return timingSafeEqual(await derive(p, Buffer.from(salt, 'hex'), 64), Buffer.from(key, 'hex'));
}

export interface User { id: string; email: string | null; name: string }
declare global { namespace Express { interface Request { user?: User } } }

export function authModule(db: Db) {
  const secret = sessionSecret();
  if (config.firebase) {
    initializeApp({ projectId: config.firebase.projectId, ...(process.env.GOOGLE_APPLICATION_CREDENTIALS ? { credential: applicationDefault() } : {}) });
  }
  const session = async (u: User) => ({
    user: u,
    token: await new SignJWT({ name: u.name, email: u.email }).setProtectedHeader({ alg: 'HS256' }).setSubject(u.id).setIssuedAt().setExpirationTime('7d').sign(secret),
  });

  async function requireUser(req: Request, _res: Response, next: NextFunction) {
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    if (!token) throw new HttpError(401, 'Sign in to continue');
    try {
      if (config.firebase) {
        const d = await getAuth().verifyIdToken(token);
        if (!d.email_verified) throw new HttpError(403, 'Verify your email address before using HackVault.');
        const u = { id: `fb_${d.uid}`, email: d.email ?? null, name: (d.name as string) || d.email?.split('@')[0] || 'Builder' };
        await db.q(`INSERT INTO users (id, email, name, provider) VALUES ($1,$2,$3,'firebase') ON CONFLICT (id) DO NOTHING`, [u.id, u.email, u.name]);
        req.user = u;
      } else {
        const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
        const [u] = await db.q<User>('SELECT id, email, name FROM users WHERE id=$1', [payload.sub]);
        if (!u) throw new Error('unknown user');
        req.user = u;
      }
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(401, 'Your session has expired. Sign in again.');
    }
    next();
  }

  const router = Router();
  const demoOnly = () => { if (config.firebase) throw new HttpError(400, 'This server uses Firebase sign-in'); };

  router.post('/register', async (req, res) => {
    demoOnly();
    const { email, password, name } = credentialsSchema.parse(req.body);
    const u = { id: `u_${randomUUID()}`, email: email.toLowerCase(), name: name || email.split('@')[0] };
    try { await db.q(`INSERT INTO users (id, email, name, password_hash, provider) VALUES ($1,$2,$3,$4,'local')`, [u.id, u.email, u.name, await hashPassword(password)]); }
    catch { throw new HttpError(409, 'An account with this email already exists'); }
    res.status(201).json(await session(u));
  });
  router.post('/login', async (req, res) => {
    demoOnly();
    const { email, password } = credentialsSchema.parse(req.body);
    const [u] = await db.q<User & { password_hash: string }>(`SELECT * FROM users WHERE lower(email)=lower($1) AND provider='local'`, [email]);
    if (!u || !(await checkPassword(password, u.password_hash))) throw new HttpError(401, 'Email or password is incorrect');
    res.json(await session({ id: u.id, email: u.email, name: u.name }));
  });
  router.post('/demo', async (_req, res) => {
    demoOnly();
    const u = { id: `u_${randomUUID()}`, email: null, name: 'Demo Builder' };
    await db.q(`INSERT INTO users (id, name, provider) VALUES ($1,$2,'demo')`, [u.id, u.name]);
    res.status(201).json(await session(u));
  });
  return { router, requireUser };
}
