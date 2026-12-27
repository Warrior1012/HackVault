import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Auth } from 'firebase/auth';
import { request, setTokenSource } from './backend';
import type { AppConfig } from '../../shared/types';

interface User { id: string; email: string | null; name: string }
interface AuthState {
  config: AppConfig; user: User | null;
  signIn(mode: 'login' | 'register', email: string, password: string, name: string): Promise<void>;
  demo(): Promise<void>; google(): Promise<void>; resetPassword(email: string): Promise<void>; logout(): Promise<void>;
}
const Ctx = createContext<AuthState>(null!);
export const useAuth = () => useContext(Ctx);
const KEY = 'hv-token';
const store = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: (v: string | null) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* storage blocked */ } },
};
let memoryToken: string | null = store.get();
let fire: Auth | null = null;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let stop: (() => void) | undefined;
    (async () => {
      const cfg = await request<AppConfig>('GET', '/config');
      setConfig(cfg);
      if (cfg.auth === 'firebase') {
        const { initializeApp } = await import('firebase/app');
        const fa = await import('firebase/auth');
        fire = fa.getAuth(initializeApp(cfg.firebase!));
        setTokenSource(async () => (await fire!.currentUser?.getIdToken()) ?? null);
        stop = fa.onAuthStateChanged(fire, async (u) => {
          if (u && !u.emailVerified) {
            setUser(null);
            setReady(true);
            void fa.signOut(fire!).catch(() => undefined);
            return;
          }
          setUser(u ? await request<User>('GET', '/me').catch(() => null) : null);
          setReady(true);
        });
      } else {
        setTokenSource(async () => memoryToken);
        if (memoryToken) setUser(await request<User>('GET', '/me').catch(() => null));
        setReady(true);
      }
    })().catch((e) => setError(e.message));
    const out = () => { memoryToken = null; store.set(null); setUser(null); };
    const profileUpdated = () => { void request<User>('GET', '/me').then(setUser).catch(() => undefined); };
    window.addEventListener('hv-signed-out', out);
    window.addEventListener('hv-profile-updated', profileUpdated);
    return () => { window.removeEventListener('hv-signed-out', out); window.removeEventListener('hv-profile-updated', profileUpdated); stop?.(); };
  }, []);

  const accept = (s: { token: string; user: User }) => { memoryToken = s.token; store.set(s.token); setUser(s.user); };
  if (error) return <p className="p-8">{error} <button className="btn btn-ghost" onClick={() => location.reload()}>Retry</button></p>;
  if (!config || !ready) return <p className="p-8 text-mist" role="status">Loading HackVault…</p>;

  const value: AuthState = {
    config, user,
    async signIn(mode, email, password, name) {
      if (config.auth === 'firebase') {
        const fa = await import('firebase/auth');
        if (mode === 'register') {
          const cred = await fa.createUserWithEmailAndPassword(fire!, email, password);
          if (name) await fa.updateProfile(cred.user, { displayName: name });
          await fa.sendEmailVerification(cred.user);
          await fa.signOut(fire!);
          throw new Error('Verification email sent. Verify your email address, then log in.');
        }
        const cred = await fa.signInWithEmailAndPassword(fire!, email, password);
        if (!cred.user.emailVerified) {
          await fa.sendEmailVerification(cred.user).catch(() => undefined);
          await fa.signOut(fire!);
          throw new Error('Your email is not verified. We sent a new verification link; check your inbox.');
        }
      } else accept(await request('POST', `/auth/${mode}`, { email, password, name }));
    },
    async demo() { accept(await request('POST', '/auth/demo', {})); },
    async google() { const fa = await import('firebase/auth'); await fa.signInWithPopup(fire!, new fa.GoogleAuthProvider()); },
    async resetPassword(email) {
      if (config.auth !== 'firebase') throw new Error('Password reset is available after Firebase Authentication is configured.');
      const fa = await import('firebase/auth');
      await fa.sendPasswordResetEmail(fire!, email);
    },
    async logout() {
      if (fire) await (await import('firebase/auth')).signOut(fire);
      memoryToken = null; store.set(null); setUser(null);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
