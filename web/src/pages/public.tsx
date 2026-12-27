import { useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { isPreview } from '../backend';
import { BixuAvatar, ErrorBox, Spectrum, Badge } from '../ui';
import { SEED } from '../../../shared/seed';
import { corpusIdf, ideaText, projectText, rankMatches } from '../../../shared/match';
import { localEmbed } from '../../../shared/text';
import { EXAMPLE } from './example';

export const Logo = ({ mark = false }: { mark?: boolean }) => (
  <Link to="/" className="flex items-center gap-3.5 font-display text-lg font-bold text-white">
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky-500 font-mono text-xs text-ink">HV</span>
    <span className={mark ? 'nav-label' : ''}>HackVault</span>
  </Link>
);

// Computed with the real matching engine against the demo records, not hand-written numbers.
function LiveExample() {
  const matches = useMemo(() => rankMatches(EXAMPLE, localEmbed(ideaText(EXAMPLE)),
    SEED.map((project) => ({ project, vec: localEmbed(projectText(project)) })), 'local', corpusIdf(SEED), 3), []);
  return (
    <div className="panel p-6">
      <p className="text-xs text-mist">Example idea, scored on demo records</p>
      <h3 className="mt-1 mb-3 text-xl">“{EXAMPLE.title}”</h3>
      <Spectrum matches={matches} />
      <ol className="mt-4 space-y-2">
        {matches.map((m, i) => (
          <li key={m.project.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-ink px-3 py-2 text-sm">
            <span>{i + 1}. {m.project.title} <span className="text-xs text-mist">(demo)</span></span>
            <span className="flex items-center gap-2"><b className="tabular-nums">{m.overall}</b><Badge category={m.category} /></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const Section = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => (
  <section id={id} className="border-t border-line py-10"><h2 className="mb-6 text-xl">{title}</h2>{children}</section>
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
          {[['how', 'How it works'], ['features', 'Features'], ['benefits', 'Who it helps']].map(([id, l]) => <button key={id} className="cursor-pointer hover:text-snow" onClick={() => jump(id)}>{l}</button>)}
          <Link className="btn btn-ghost" to={user ? '/app' : '/signin'}>{user ? 'Dashboard' : 'Log in'}</Link>
        </nav>
      </header>

      <section className="grid items-center gap-10 py-10 lg:grid-cols-2 lg:py-16">
        <div className="rise">
          <h1 className="text-4xl leading-tight sm:text-5xl">Ideas deserve a history.</h1>
          <p className="mt-5 max-w-md text-lg text-mist">Discover what's already been built. Understand where your idea overlaps. Find what makes it different.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link className="btn btn-primary" to={cta} state={{ from: '/app/check' }}>Check your idea</Link>
            <button className="btn btn-ghost" onClick={() => jump('how')}>See how it works</button>
          </div>
        </div>
        <LiveExample />
      </section>

      <Section id="how" title="How it works">
        <ol className="grid gap-4 md:grid-cols-4">
          {[['Describe your idea', 'Problem, audience, solution, features and stack.'], ['Compare', 'Vector and keyword search pull the five most relevant indexed projects.'], ['Read the evidence', 'See overlaps and differences field by field, with sources.'], ['Sharpen and record', 'Get gap suggestions, then save timestamped versions privately.']].map(([t, d], i) => (
            <li key={t} className="panel p-5"><span className="text-sm text-mist">Step {i + 1}</span><h3 className="mt-2 text-lg">{t}</h3><p className="mt-1 text-sm text-mist">{d}</p></li>
          ))}
        </ol>
      </Section>

      <Section id="features" title="Features">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[['Bixu AI companion', 'Shape ideas, inspect project briefs, plan an MVP and practise your hackathon pitch with Bixu.'], ['Originality report', 'A transparent score broken into six measurable parts.'], ['Gap Coach', 'Differentiators, missing features and audiences, tied to the retrieved records.'], ['Winner archive', 'Search and filter projects by domain, event, year and achievement.'], ['Private Idea Vault', 'Version history, team list and SHA-256 file integrity checks.'], ['Judge view', 'Side-by-side evidence for human reviewers, with no automatic verdicts.'], ['Private by default', 'Your ideas join the public index only if you publish them.']].map(([t, d]) => (
            <article key={t} className="panel p-5">{t === 'Bixu AI companion' && <div className="mb-3"><BixuAvatar small /></div>}<h3 className="text-lg">{t}</h3><p className="mt-2 text-sm text-mist">{d}</p></article>
          ))}
        </div>
      </Section>

      <Section id="benefits" title="Who it helps">
        <div className="grid gap-4 md:grid-cols-3">
          {[['Participants', ['Spot crowded ideas early', 'Find a sharper angle', 'Keep a dated record of your work']], ['Judges', ['Search related work quickly', 'Compare submissions with evidence', 'Stay in charge of the decision']], ['Organizers', ['Keep past projects discoverable', 'Import your gallery with source links', 'Encourage building on prior work openly']]].map(([who, items]) => (
            <article key={who as string} className="panel p-6"><h3 className="text-xl">{who}</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-mist">{(items as string[]).map((x) => <li key={x}>{x}</li>)}</ul></article>
          ))}
        </div>
      </Section>

      <footer className="flex flex-wrap justify-between gap-3 border-t border-line py-8 text-sm text-mist">
        <span>HackVault · Know What's Built. Build What's Next.</span>
        <span className="flex flex-wrap gap-x-4"><Link className="hover:text-snow" to="/terms">Terms</Link><Link className="hover:text-snow" to="/privacy">Privacy</Link><span>The bundled projects are fictional demo records.</span></span>
      </footer>
    </div>
  );
}

export function SignIn() {
  const { user, config, signIn, demo, google, resetPassword } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ email: '', password: '', name: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const from = (useLocation().state as { from?: string })?.from ?? '/app';
  const nav = useNavigate();
  if (user) return <Navigate to={from} replace />;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(''); setInfo('');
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
      <div className="panel mt-6 space-y-4 p-6">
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
          {config.auth === 'firebase' && mode === 'login' && <button type="button" className="cursor-pointer text-sm text-electric underline" disabled={busy} onClick={() => {
            if (!form.email.trim()) { setError('Enter your email address first.'); return; }
            setBusy(true); setError(''); setInfo('');
            void resetPassword(form.email.trim()).then(() => setInfo('Password reset email sent. Check your inbox.')).catch((e: any) => setError(e.message)).finally(() => setBusy(false));
          }}>Forgot password?</button>}
          <button className="cursor-pointer text-sm text-electric underline" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setInfo(''); }}>
            {mode === 'login' ? 'New here? Sign up' : 'Already have an account? Log in'}
          </button>
        </>}
        {config.auth === 'firebase'
          ? <button className="btn btn-ghost w-full" disabled={busy} onClick={() => run(google)}>Continue with Google</button>
          : <>
            <button className={`btn w-full ${isPreview ? 'btn-primary' : 'btn-ghost'}`} disabled={busy} onClick={() => run(demo)}>Try the demo</button>
            {!isPreview && <p className="text-xs text-mist">Demo mode: accounts are stored on this server. Google sign-in appears once Firebase is configured.</p>}
          </>}
        {info && <p className="rounded-xl border border-sky-400/30 bg-sky-400/10 p-3 text-sm text-sky-200" role="status">{info}</p>}
        {error && <ErrorBox message={error} />}
      </div>
    </div>
  );
}

const Doc = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="mx-auto max-w-2xl px-4 py-10">
    <Logo />
    <article className="panel mt-6 space-y-5 p-6 text-sm leading-relaxed text-mist">
      <h1 className="text-2xl text-white">{title}</h1>
      <p className="rounded-lg border border-partial/40 bg-partial/10 p-3 text-xs text-snow">Draft written for this build. Have it reviewed against your jurisdiction before real users sign up.</p>
      {children}
      <p><Link className="text-electric underline" to="/">Back to home</Link></p>
    </article>
  </div>
);
const H = ({ children }: { children: React.ReactNode }) => <h2 className="pt-2 text-base text-white">{children}</h2>;

export const Terms = () => (
  <Doc title="Terms of use">
    <H>What HackVault does</H>
    <p>HackVault compares your idea with the projects in its index and shows where the wording and features overlap. It also lets you keep private, versioned records of your ideas.</p>
    <H>Scores are not verdicts</H>
    <p>A similarity score is not proof of plagiarism, ownership or originality. Scores compare text in the records HackVault has indexed. Use them as one input and check the original sources. The service does not decide who owns an idea.</p>
    <H>Demo data</H>
    <p>The bundled projects, events, teams and links are fictional. They exist so the product can be tried without real records.</p>
    <H>Your content</H>
    <p>You keep ownership of what you submit. You must have the right to submit it. An idea is private unless you choose to publish it. Publishing makes the latest version, your display name and its details searchable by other signed-in users until you unpublish.</p>
    <H>Files and AI assistance</H>
    <p>Bixu can provide suggestions, draft presentations and help inspect project source files. AI output can be wrong or incomplete; review it before relying on it. Similarity results and Bixu suggestions are not guarantees of originality, safety, quality or winning. ZIP/TXT inspection is limited to readable source files and does not execute uploaded code.</p>
    <p>Raw project uploads are processed in memory and not retained by the upload flow. Bixu chat messages are deleted after 24 hours. A summary is retained only when you explicitly save it to Learning Memory, and you can delete that summary later.</p>
    <H>Community</H>
    <p>Team Finder is opt-in. You are responsible for the content of your profile, team requests and direct messages. Only share information you are comfortable disclosing to the people involved.</p>
    <H>Stored files</H>
    <p>Files added to Idea Vault remain stored until you delete them or the parent idea. They are not scanned for viruses. A stored SHA-256 hash shows that a file has not changed since upload. It does not prove who created it, and the timestamp comes from the server.</p>
    <H>Acceptable use</H>
    <p>Do not upload unlawful content, other people's confidential material, or malware, and do not try to access other users' data.</p>
    <H>No warranty</H>
    <p>The service is provided as is, without warranties. Matching weights and cut-offs are hand-set and not validated against human judgement. We may change or stop the service at any time.</p>
  </Doc>
);

export const Privacy = () => (
  <Doc title="Privacy policy">
    <H>What is stored</H>
    <p>Your name and email, and either a password hash (demo accounts) or a sign-in managed by Firebase Authentication. Ideas, their version history, team members you list (name, email, role), uploaded files with their hashes, and the originality checks you run.</p>
    <H>Who can see it</H>
    <p>Your ideas, versions, team lists and files are private to your account and protected by row-level security in the database. Only ideas you explicitly publish become searchable by others. Deleting an idea removes its history and files.</p>
    <H>Gemini and Bixu</H>
    <p>If Gemini is enabled, idea text, retrieved project text, Bixu chat prompts, saved Bixu summaries and the text extracted from ZIP/TXT uploads are sent to Google for AI processing. Project uploads are parsed in memory and are not saved by the upload flow. Without a Gemini key, Bixu chat uses built-in rules; automatic project extraction is unavailable.</p>
    <p>Bixu conversation messages are deleted after 24 hours by the server's scheduled cleanup. A short idea summary is stored only if you explicitly consent to save it in Learning Memory; it remains until you delete it. Saved summaries are retrieved as context and are not used to fine-tune model weights.</p>
    <H>Voice</H>
    <p>Voice input uses the speech-recognition service provided by your browser. HackVault does not store audio recordings. Check your browser's own privacy settings for how speech recognition is processed.</p>
    <H>Community profiles and chats</H>
    <p>Your builder profile is hidden by default. If you enable discoverability and teammate availability, your display name, handle, bio, avatar, skills and interests appear in Team Finder. Your email is not public. Team requests and direct messages are visible to their participants.</p>
    <H>On your device</H>
    <p>The browser stores a sign-in token and an unsaved draft of the idea form in local storage. Fonts are loaded from Google Fonts, which means your browser contacts Google when a page loads.</p>
    <H>Your choices</H>
    <p>You can unpublish or delete any idea, remove team members and delete uploaded files at any time from the Idea Vault.</p>
  </Doc>
);
