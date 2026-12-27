import { useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { isPreview } from '../backend';
import { ErrorBox, Spectrum, Badge } from '../ui';
import { SEED } from '../../../shared/seed';
import { corpusIdf, ideaText, projectText, rankMatches } from '../../../shared/match';
import { localEmbed } from '../../../shared/text';
import { EXAMPLE } from './example';
import { DiscoveryGlobe } from '../components/DiscoveryGlobe';

export const Logo = () => (
  <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold">
    <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-violet to-electric text-sm">HV</span>HackVault
  </Link>
);

// Computed with the real matching engine against the demo records, not hand-written numbers.
function LiveExample() {
  const matches = useMemo(() => rankMatches(EXAMPLE, localEmbed(ideaText(EXAMPLE)),
    SEED.map((project) => ({ project, vec: localEmbed(projectText(project)) })), 'local', corpusIdf(SEED), 3), []);
  return (
    <div className="glass rise p-6">
      <p className="text-xs text-mist">Example idea, scored on demo records</p>
      <h3 className="mt-1 mb-3 text-xl">“{EXAMPLE.title}”</h3>
      <Spectrum matches={matches} />
      <ol className="mt-4 space-y-2">
        {matches.map((m, i) => (
          <li key={m.project.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2 text-sm">
            <span>{i + 1}. {m.project.title} <span className="text-xs text-mist">(demo)</span></span>
            <span className="flex items-center gap-2"><b className="tabular-nums">{m.overall}</b><Badge category={m.category} /></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const Section = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => (
  <section id={id} className="py-14"><h2 className="mb-8 text-3xl font-bold">{title}</h2>{children}</section>
);
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

export function Landing() {
  const { user } = useAuth();
  const cta = user ? '/app/check' : '/signin';
  return (
    <div className="mx-auto max-w-6xl px-4">
      <header className="flex flex-wrap items-center justify-between gap-3 py-5">
        <Logo />
        <nav className="flex flex-wrap items-center gap-4 text-sm text-mist">
          {[['how', 'How it works'], ['features', 'Features'], ['benefits', 'Who it helps']].map(([id, l]) => <button key={id} className="cursor-pointer hover:text-white" onClick={() => jump(id)}>{l}</button>)}
          <Link className="btn btn-ghost" to={user ? '/app' : '/signin'}>{user ? 'Dashboard' : 'Log in'}</Link>
        </nav>
      </header>

      <section className="grid items-center gap-10 py-10 lg:grid-cols-2 lg:py-16">
        <div className="rise">
          <h1 className="text-4xl leading-tight font-bold sm:text-6xl">Know what's built.<br /><span className="bg-gradient-to-r from-violet to-electric bg-clip-text text-transparent">Build what's next.</span></h1>
          <p className="mt-5 max-w-xl text-lg text-mist">Before you spend 36 hours on an idea, see which indexed hackathon projects already overlap with it, where yours differs and what to add.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link className="btn btn-primary" to={cta} state={{ from: '/app/check' }}>Check your idea</Link>
            <button className="btn btn-ghost" onClick={() => jump('how')}>See how it works</button>
          </div>
        </div>
        <LiveExample />
      </section>

      <section className="atlas-section" aria-labelledby="atlas-title">
        <div className="atlas-copy">
          <p className="atlas-kicker">THE WORLD IS YOUR PLAYGROUND</p>
          <h2 id="atlas-title">Ideas have no borders.</h2>
          <p>Hackathons bring builders together across disciplines, cities and continents. HackVault gives that work a place to be discovered.</p>
          <div className="atlas-tags"><span>Discover</span><span>Compare</span><span>Build forward</span></div>
        </div>
        <DiscoveryGlobe />
      </section>

      <Section id="how" title="How it works">
        <ol className="grid gap-4 md:grid-cols-4">
          {[['Describe your idea', 'Problem, audience, solution, features and stack.'], ['Compare', 'Vector and keyword search pull the five most relevant indexed projects.'], ['Read the evidence', 'See overlaps and differences field by field, with sources.'], ['Sharpen and record', 'Get gap suggestions, then save timestamped versions privately.']].map(([t, d], i) => (
            <li key={t} className="glass p-5"><span className="font-display text-3xl text-violet">{i + 1}</span><h3 className="mt-2 text-lg">{t}</h3><p className="mt-1 text-sm text-mist">{d}</p></li>
          ))}
        </ol>
      </Section>

      <Section id="features" title="Features">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[['Originality report', 'A transparent score broken into six measurable parts.'], ['Gap Coach', 'Differentiators, missing features and audiences, tied to the retrieved records.'], ['Winner archive', 'Search and filter projects by domain, event, year and achievement.'], ['Private Idea Vault', 'Version history, team list and SHA-256 file integrity checks.'], ['Judge view', 'Side-by-side evidence for human reviewers, with no automatic verdicts.'], ['Private by default', 'Your ideas join the public index only if you publish them.']].map(([t, d]) => (
            <article key={t} className="glass p-5"><h3 className="text-lg">{t}</h3><p className="mt-2 text-sm text-mist">{d}</p></article>
          ))}
        </div>
      </Section>

      <Section id="benefits" title="Who it helps">
        <div className="grid gap-4 md:grid-cols-3">
          {[['Participants', ['Spot crowded ideas early', 'Find a sharper angle', 'Keep a dated record of your work']], ['Judges', ['Search related work quickly', 'Compare submissions with evidence', 'Stay in charge of the decision']], ['Organizers', ['Keep past projects discoverable', 'Import your gallery with source links', 'Encourage building on prior work openly']]].map(([who, items]) => (
            <article key={who as string} className="glass p-6"><h3 className="text-xl">{who}</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-mist">{(items as string[]).map((x) => <li key={x}>{x}</li>)}</ul></article>
          ))}
        </div>
      </Section>

      <footer className="flex flex-wrap justify-between gap-3 border-t border-line py-8 text-sm text-mist">
        <span>HackVault · Know What's Built. Build What's Next.</span>
        <span>The bundled projects are fictional demo records.</span>
      </footer>
    </div>
  );
}

export function SignIn() {
  const { user, config, signIn, demo, google } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ email: '', password: '', name: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const from = (useLocation().state as { from?: string })?.from ?? '/app';
  const nav = useNavigate();
  if (user) return <Navigate to={from} replace />;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); nav(from, { replace: true }); }
    catch (e: any) {
      setError(/auth\/(invalid-credential|wrong-password|user-not-found)/.test(e.message) ? 'Email or password is incorrect'
        : /email-already-in-use/.test(e.message) ? 'An account with this email already exists' : e.message);
    } finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); void run(() => signIn(mode, form.email.trim(), form.password, form.name.trim())); };
  const input = (key: keyof typeof form, label: string, type: string, extra: object = {}) => (
    <label className="block text-sm">{label}<input className="field mt-1" type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...extra} /></label>
  );
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Logo />
      <div className="glass rise mt-6 space-y-4 p-6">
        {isPreview ? <>
          <h1 className="text-2xl font-bold">Open the preview</h1>
          <p className="text-sm text-mist">No password needed. Sign-up and Google login run in the full app.</p>
        </> : <>
          <h1 className="text-2xl font-bold">{mode === 'login' ? 'Log in' : 'Create your account'}</h1>
          <form className="space-y-3" onSubmit={submit}>
            {mode === 'register' && input('name', 'Name', 'text', { autoComplete: 'name' })}
            {input('email', 'Email', 'email', { required: true, autoComplete: 'email' })}
            {input('password', 'Password', 'password', { required: true, minLength: 8, autoComplete: mode === 'login' ? 'current-password' : 'new-password' })}
            <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}</button>
          </form>
          <button className="cursor-pointer text-sm text-blue-300 underline" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
            {mode === 'login' ? 'New here? Sign up' : 'Already have an account? Log in'}
          </button>
        </>}
        {config.auth === 'firebase'
          ? <button className="btn btn-ghost w-full" disabled={busy} onClick={() => run(google)}>Continue with Google</button>
          : <>
            <button className={`btn w-full ${isPreview ? 'btn-primary' : 'btn-ghost'}`} disabled={busy} onClick={() => run(demo)}>Try the demo</button>
            {!isPreview && <p className="text-xs text-mist">Demo mode: accounts are stored on this server. Google sign-in appears once Firebase is configured.</p>}
          </>}
        {error && <ErrorBox message={error} />}
      </div>
    </div>
  );
}
