import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, MemoryRouter, Link, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import './styles.css';
import { AuthProvider, useAuth } from './auth';
import { isPreview } from './backend';
import { Landing, SignIn, Logo } from './pages/public';
import { Dashboard, Check, ReportPage } from './pages/check';
import { Archive, ProjectPage, Judge } from './pages/archive';
import { Vault, IdeaPage } from './pages/vault';

const NAV = [['/app', 'Dashboard'], ['/app/check', 'Idea Checker'], ['/app/archive', 'Winner Archive'], ['/app/vault', 'Idea Vault'], ['/app/judge', 'Judge View']];

function Shell() {
  const { user, logout, config, demo } = useAuth();
  const [open, setOpen] = useState(false);
  const demoStarted = useRef(false);

  // Local/demo mode opens as a guest demo session instead of forcing a sign-in screen.
  useEffect(() => {
    if (!user && config.auth !== 'firebase' && !demoStarted.current) {
      demoStarted.current = true;
      void demo();
    }
  }, [user, config.auth, demo]);

  if (!user) {
    return (
      <p className="p-8 text-mist" role="status">
        {config.auth === 'firebase' ? 'Sign in is required because Firebase authentication is enabled.' : 'Opening HackVault demo…'}
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 md:flex md:gap-8">
      <aside className="py-4 md:sticky md:top-0 md:flex md:h-screen md:w-52 md:shrink-0 md:flex-col md:py-6">
        <div className="flex items-center justify-between"><Logo /><button className="btn btn-ghost md:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button></div>
        <nav className={`${open ? 'flex' : 'hidden'} mt-4 flex-col gap-1 md:mt-8 md:flex md:flex-1`}>
          {NAV.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/app'} onClick={() => setOpen(false)}
              className={({ isActive }) => `rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-violet/20 font-semibold text-white' : 'text-mist hover:bg-white/5'}`}>{label}</NavLink>
          ))}
          <div className="mt-4 border-t border-line pt-4 md:mt-auto">
            <p className="truncate text-sm">{user.name}</p>
            <p className="mb-3 text-xs text-mist">AI: {config.ai === 'gemini' ? 'Gemini' : 'local fallback (no Gemini key)'}<br />Data: {config.database === 'browser' ? 'this browser only' : config.database}</p>
            <button className="btn btn-ghost w-full" onClick={logout}>Log out</button>
          </div>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 py-4 pb-16 md:py-8">
        {isPreview && <p className="mb-4 rounded-lg border border-electric/40 bg-electric/10 px-3 py-2 text-xs">Browser preview: no server, database or Gemini. Your data stays in this browser. The downloadable project runs the full stack.</p>}
        <Outlet />
      </main>
    </div>
  );
}

// The hosted preview frame does not support path-style hashes.
const Router = isPreview ? MemoryRouter : HashRouter;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/signin" element={<Landing />} />
          <Route path="/app" element={<Shell />}>
            <Route index element={<Dashboard />} />
            <Route path="check" element={<Check />} />
            <Route path="report/:id" element={<ReportPage />} />
            <Route path="archive" element={<Archive />} />
            <Route path="archive/:slug" element={<ProjectPage />} />
            <Route path="vault" element={<Vault />} />
            <Route path="vault/:id" element={<IdeaPage />} />
            <Route path="judge" element={<Judge />} />
          </Route>
          <Route path="*" element={<p className="p-8">Page not found. <Link className="underline" to="/">Go home</Link></p>} />
        </Routes>
      </Router>
    </AuthProvider>
  </StrictMode>,
);
