import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, MemoryRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import './styles.css';
import { BixuAvatar } from './ui';
import { AuthProvider, useAuth } from './auth';
import { isPreview } from './backend';
import { Landing, SignIn, Logo, Terms, Privacy } from './pages/public';
import { Check, ReportPage } from './pages/check';
import { Dashboard } from './pages/earth';
import { Archive, ProjectPage, Judge } from './pages/archive';
import { Vault, IdeaPage } from './pages/vault';
import { IdeaLab } from './pages/lab';
import { TeamFinder, ChatPage, SettingsPage } from './pages/community';

const I = (d: string) => <svg className="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const NAV: [string, string, string, string][] = [
  ['/app', 'Global Earth', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.6 9h16.8M3.6 15h16.8M12 3a14.5 14.5 0 0 1 0 18M12 3a14.5 14.5 0 0 0 0 18', 'text-sky-400'],
  ['/app/check', 'Check Idea', 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11', 'text-rose-400'],
  ['/app/lab', 'AI Idea Lab', 'M12 3v3m0 12v3M3 12h3m12 0h3M5.64 5.64l2.12 2.12m8.48 8.48 2.12 2.12m0-12.72-2.12 2.12m-8.48 8.48-2.12 2.12M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'text-cyan-300'],
  ['/app/judge', 'Judge View', 'M12 3v18M5 8l7-5 7 5M4 14l3-6 3 6a3 3 0 0 1-6 0zM14 14l3-6 3 6a3 3 0 0 1-6 0z', 'text-amber-400'],
  ['/app/archive', 'Winner Arena', 'M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2z', 'text-emerald-400'],
  ['/app/vault', 'Idea Vault', 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 10h18M9 15h6', 'text-sky-400'],
  ['/app/teammates', 'Team Finder', 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm4 5a4 4 0 0 1 4 4v2m-1-15a4 4 0 0 1 0 8', 'text-emerald-300'],
  ['/app/chat', 'Chats', 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3H13a8.5 8.5 0 0 1 8 8v.5z', 'text-cyan-300'],
  ['/app/settings', 'Profile & Settings', 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 3.1-.2-.1a1.7 1.7 0 0 0-1.8.2l-.1.1h-3.6l-.1-.2a1.7 1.7 0 0 0-1.5-1l-.2.1-3.1-1.8.1-.2a1.7 1.7 0 0 0-.2-1.8l-.1-.1v-3.6l.2-.1a1.7 1.7 0 0 0 1-1.5l-.1-.2 1.8-3.1.2.1a1.7 1.7 0 0 0 1.8-.2l.1-.1h3.6l.1.2a1.7 1.7 0 0 0 1.5 1l.2-.1 3.1 1.8-.1.2a1.7 1.7 0 0 0 .2 1.8l.1.1v3.6z', 'text-amber-300'],
];

function Shell() {
  const { user, logout, config } = useAuth();
  const [open, setOpen] = useState(false);
  const here = useLocation().pathname;
  if (!user) return <Navigate to="/signin" state={{ from: here }} replace />;
  const full = here === '/app';
  const initials = (user.name || user.email || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const links = (labels: boolean) => NAV.map(([to, label, d, c]) => (
    <NavLink key={to} to={to} end={to === '/app'} onClick={() => setOpen(false)}
      className={({ isActive }) => `flex h-11 items-center gap-3.5 rounded-xl border px-2.5 text-xs font-semibold transition ${isActive ? 'border-sky-400/40 bg-sky-500/15 text-white' : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'}`}>
      {to === '/app/lab' ? <BixuAvatar small /> : <span className={c}>{I(d)}</span>}<span className={labels ? 'nav-label' : ''}>{label}</span>
    </NavLink>
  ));
  return (
    <div className="min-h-screen lg:pl-16">
      <header className="sticky top-0 z-40 flex h-[53px] items-center justify-between border-b border-line bg-space-850 px-4 lg:hidden">
        <Logo />
        <button className="btn btn-ghost" aria-expanded={open} aria-label="Toggle menu" onClick={() => setOpen(!open)}>Menu</button>
      </header>
      {open && (
        <div className="fixed inset-x-0 top-[53px] bottom-0 z-50 bg-black/80 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)}>
          <nav className="flex h-full w-64 flex-col gap-1.5 border-r border-line bg-space-850 p-3" onClick={(e) => e.stopPropagation()}>
            {links(false)}
            <div className="mt-auto border-t border-line pt-3 text-xs text-mist">
              <p className="truncate text-sm text-white">{user.name}</p>
              <p className="mb-3">AI: {config.ai === 'gemini' ? 'Gemini' : 'local fallback'} · Data: {config.database === 'browser' ? 'this browser only' : config.database}</p>
              <button className="btn btn-ghost w-full" onClick={logout}>Log out</button>
            </div>
          </nav>
        </div>
      )}
      <aside id="rail" className="fixed inset-y-0 left-0 z-40 hidden flex-col justify-between overflow-hidden border-r border-line bg-space-850/95 backdrop-blur-xl select-none lg:flex">
        <div>
          <div className="flex h-16 items-center gap-3.5 border-b border-line px-4"><Logo mark /></div>
          <nav className="mt-2 space-y-1.5 p-2.5">{links(true)}</nav>
        </div>
        <div className="space-y-1 border-t border-line p-2.5">
          <button onClick={logout} className="flex h-11 w-full cursor-pointer items-center gap-3.5 rounded-xl border border-transparent px-2.5 text-xs font-semibold text-slate-400 hover:bg-white/5 hover:text-white">
            {I('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9')}<span className="nav-label">Log out</span>
          </button>
          <div className="flex items-center gap-3 p-1.5">
            <div className="grid size-8 shrink-0 place-items-center rounded-full border border-sky-400/50 bg-sky-500/20 font-mono text-xs font-bold text-sky-300">{initials}</div>
            <div className="nav-label min-w-0 text-xs"><p className="max-w-36 truncate font-semibold text-white">{user.name}</p>
              <p className="font-mono text-[10px] text-mist">AI: {config.ai === 'gemini' ? 'Gemini' : 'local'} · {config.database === 'browser' ? 'browser' : config.database}</p></div>
          </div>
        </div>
      </aside>
      <main className={full ? '' : 'mx-auto w-full max-w-[1380px] min-w-0 px-4 py-6 pb-16 md:px-8 md:py-8'}>
        {isPreview && !full && <p className="mb-4 rounded-lg border border-electric/40 bg-electric/10 px-3 py-2 text-xs">Browser preview: no server, database or Gemini. Your data stays in this browser. The downloadable project runs the full stack.</p>}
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
          <Route path="/signin" element={<SignIn />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/app" element={<Shell />}>
            <Route index element={<Dashboard />} />
            <Route path="check" element={<Check />} />
            <Route path="lab" element={<IdeaLab />} />
            <Route path="teammates" element={<TeamFinder />} />
            <Route path="chat" element={<ChatPage />} />
            <Route path="settings" element={<SettingsPage />} />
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
