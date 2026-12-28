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
  <Link to="/" className="brand-lockup">
    <span className="brand-mark" aria-hidden="true"><span>H</span><span>V</span></span>
    <span className={mark ? 'nav-label' : ''}>Hack<span className="brand-word-accent">Vault</span></span>
  </Link>
);

// Computed with the real matching engine against the demo records, not hand-written numbers.
function LiveExample() {
  const matches = useMemo(() => rankMatches(EXAMPLE, localEmbed(ideaText(EXAMPLE)),
    SEED.map((project) => ({ project, vec: localEmbed(projectText(project)) })), 'local', corpusIdf(SEED), 3), []);
  return (
    <div className="panel live-example-card p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow">Live matching preview</p>
        <span className="chip !border-amber-400/30 !text-amber-200">DEMO RECORDS</span>
      </div>
      <p className="text-xs text-mist">Example idea, scored against the bundled sample index</p>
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
  <section id={id} className="landing-section scroll-mt-24">
    <div className="landing-section-heading">
      <p className="section-index">HackVault / {id}</p>
      <h2>{title}</h2>
    </div>
    {children}
  </section>
);
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

export function Landing() {
  const { user } = useAuth();
  const cta = user ? '/app/check' : '/signin';
  return (
    <div className="landing-page mx-auto w-full max-w-[1480px] px-4 sm:px-6 lg:px-10">
      <header className="landing-nav">
        <Logo />
        <nav className="landing-nav-links" aria-label="Main navigation">
          <button onClick={() => jump('how')}>How it works</button>
          <button onClick={() => jump('features')}>Features</button>
          <button onClick={() => jump('benefits')}>Who it helps</button>
          <Link className="btn btn-ghost" to={user ? '/app' : '/signin'}>{user ? 'Open dashboard' : 'Log in'}</Link>
        </nav>
      </header>
      <main>
        <section className="landing-hero">
          <div className="hero-copy rise">
            <p className="eyebrow hero-kicker"><span className="live-dot" /> THE BUILD INTELLIGENCE NETWORK</p>
            <h1 className="hero-title">Build what’s next.<span className="hero-gradient">Not what’s already built.</span></h1>
            <p className="hero-lead">Before you spend weeks building an idea, see what’s already out there. Compare your concept with indexed hackathon projects, inspect the evidence and find a sharper direction.</p>
            <div className="hero-actions">
              <Link className="btn btn-primary !px-5 !py-3" to={cta} state={{ from: '/app/check' }}>Check your idea <span aria-hidden="true">↗</span></Link>
              <Link className="btn btn-ghost !px-5 !py-3" to={user ? '/app/archive' : '/signin'}>Explore HackVault</Link>
            </div>
            <div className="hero-points">
              <span><i className="point-dot point-dot--cyan" /> Evidence-led matching</span>
              <span><i className="point-dot point-dot--green" /> Private by default</span>
              <span><i className="point-dot point-dot--gold" /> Source-linked projects</span>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="hero-orbit" /><div className="hero-orbit hero-orbit--inner" />
            <div className="hero-globe">
              <svg viewBox="0 0 440 440" role="presentation">
                <defs>
                  <clipPath id="hero-globe-clip"><circle cx="220" cy="220" r="162" /></clipPath>
                  <radialGradient id="hero-ocean" cx="34%" cy="25%" r="78%">
                    <stop offset="0%" stopColor="#164d83" /><stop offset="48%" stopColor="#0b3970" /><stop offset="100%" stopColor="#071a39" />
                  </radialGradient>
                  <radialGradient id="hero-globe-shine" cx="28%" cy="19%" r="77%">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity=".23" /><stop offset="52%" stopColor="#58d8f0" stopOpacity=".035" /><stop offset="100%" stopColor="#020713" stopOpacity=".58" />
                  </radialGradient>
                  <linearGradient id="hero-land" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#b0e58a" /><stop offset="55%" stopColor="#5eaa61" /><stop offset="100%" stopColor="#2e775c" />
                  </linearGradient>
                  <filter id="hero-glow"><feGaussianBlur stdDeviation="10" /></filter>
                </defs>
                <circle cx="220" cy="220" r="177" fill="#26b9d2" opacity=".09" filter="url(#hero-glow)" />
                <circle cx="220" cy="220" r="162" fill="url(#hero-ocean)" stroke="#54d7e8" strokeOpacity=".52" strokeWidth="1.5" />
                <g clipPath="url(#hero-globe-clip)">
                  <path d="M77 127 L102 100 126 91 151 103 168 92 188 104 197 125 182 138 181 157 157 163 149 184 127 188 114 211 96 201 87 178 70 159Z" fill="url(#hero-land)" stroke="#a5e3a0" strokeOpacity=".42" strokeWidth="1.2" />
                  <path d="M184 73 L213 58 244 67 263 82 282 82 296 99 323 103 344 126 326 142 302 139 294 157 269 158 255 178 234 171 218 153 198 147 190 126 171 116Z" fill="url(#hero-land)" stroke="#a5e3a0" strokeOpacity=".42" strokeWidth="1.2" />
                  <path d="M211 166 L234 165 252 184 258 209 246 233 238 258 218 280 207 306 188 291 181 265 168 239 173 214 184 190Z" fill="url(#hero-land)" stroke="#a5e3a0" strokeOpacity=".42" strokeWidth="1.2" />
                  <path d="M286 253 L316 241 348 248 369 269 355 290 327 299 309 321 281 317 263 295Z" fill="url(#hero-land)" stroke="#a5e3a0" strokeOpacity=".42" strokeWidth="1.2" />
                  <path d="M71 253 L99 244 118 264 111 288 89 302 70 283Z" fill="#397f62" stroke="#a5e3a0" strokeOpacity=".28" />
                  <path d="M323 172 L344 167 358 181 348 201 329 197Z" fill="#78bd70" stroke="#a5e3a0" strokeOpacity=".28" />
                  <g fill="none" stroke="#87d8e8" strokeOpacity=".28" strokeWidth="1.4">
                    <ellipse cx="220" cy="220" rx="160" ry="61" /><ellipse cx="220" cy="220" rx="160" ry="112" />
                    <path d="M220 57 C145 130 145 310 220 383" /><path d="M220 57 C295 130 295 310 220 383" /><path d="M61 220 H379" />
                  </g>
                  <circle cx="220" cy="220" r="162" fill="url(#hero-globe-shine)" />
                </g>
                <circle cx="220" cy="220" r="162" fill="none" stroke="#89ecf2" strokeOpacity=".32" />
              </svg>
              <span className="absolute left-[54%] top-[35%] size-3 rounded-full border-2 border-cyan-100 bg-cyan-400 shadow-[0_0_0_7px_rgba(34,211,238,.17),0_0_28px_rgba(34,211,238,.95)]" />
              <span className="absolute left-[39%] top-[49%] size-3 rounded-full border-2 border-rose-100 bg-rose-400 shadow-[0_0_0_7px_rgba(251,113,133,.16),0_0_28px_rgba(251,113,133,.9)]" />
              <span className="absolute left-[64%] top-[57%] size-3 rounded-full border-2 border-emerald-100 bg-emerald-400 shadow-[0_0_0_7px_rgba(52,211,153,.16),0_0_28px_rgba(52,211,153,.9)]" />
            </div>
            <div className="hero-float-card hero-float-card--top">
              <p className="hero-float-label">IDEA MATCHING SIGNAL</p>
              <div className="hero-float-main"><span className="point-dot point-dot--cyan" /> Similar work, made visible</div>
              <p className="hero-float-sub">Compare concepts with indexed builds</p>
              <div className="hero-float-bars"><span /><span /><span /><span /></div>
            </div>
            <div className="hero-float-card hero-float-card--bottom">
              <p className="hero-float-label">YOUR IDEAS STAY YOURS</p>
              <div className="hero-float-main"><span className="point-dot point-dot--green" /> Private until you publish</div>
              <p className="hero-float-sub">Inspect sources. Keep control.</p>
            </div>
            <p className="hero-art-caption">DISCOVER · COMPARE · BUILD</p>
          </div>
        </section>

        <div className="landing-valuebar">
          <article><p className="value-kicker">01 / DISCOVER</p><h3>See what’s already been built</h3><p>Explore sourced projects from past hackathons.</p></article>
          <article><p className="value-kicker">02 / UNDERSTAND</p><h3>Read the overlap, not just a score</h3><p>Trace similarity back to evidence and sources.</p></article>
          <article><p className="value-kicker">03 / IMPROVE</p><h3>Turn insight into your next move</h3><p>Refine your idea with practical suggestions.</p></article>
        </div>

        <Section id="how" title="A clearer path from idea to execution">
          <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              ['Describe your idea', 'Set out the problem, audience, solution, features and technology stack.'],
              ['Compare it with prior work', 'Search uses semantic and keyword signals to surface relevant indexed projects.'],
              ['Inspect the evidence', 'See where projects overlap and differ, with source links to investigate.'],
              ['Sharpen your direction', 'Use practical gap suggestions, then save dated versions in your private vault.'],
            ].map(([title, description], index) => (
              <li key={title} className="panel step-card">
                <div className="step-top"><span className="step-number">0{index + 1}</span><span className="step-line" /></div>
                <h3>{title}</h3><p>{description}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="features" title="Everything you need around the build">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ['01', 'Bixu AI companion', 'Shape ideas, inspect project briefs, plan an MVP and practise your hackathon pitch with Bixu.', ''],
              ['02', 'Originality report', 'A transparent score broken into six measurable parts, with the matched evidence visible.', 'feature-icon--green'],
              ['03', 'Gap Coach', 'Find differentiators, missing features and underserved audiences tied to retrieved records.', 'feature-icon--violet'],
              ['04', 'Winner archive', 'Search and filter projects by domain, event, year, achievement and location.', 'feature-icon--gold'],
              ['05', 'Private Idea Vault', 'Keep version history, manage team details and check file integrity.', 'feature-icon--cyan'],
              ['06', 'Judge view', 'Review related work side by side. Evidence supports human judgement, never replaces it.', 'feature-icon--rose'],
            ].map(([number, title, description, color]) => (
              <article key={title} className="panel feature-card">
                <div className={'feature-icon ' + color}>{number}</div><h3>{title}</h3><p>{description}</p>
              </article>
            ))}
          </div>
        </Section>

        <Section id="benefits" title="One workspace. Three perspectives.">
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ['For builders', ['Spot crowded ideas early', 'Find a more focused angle', 'Keep a dated record of your work']],
              ['For judges', ['Find related projects quickly', 'Compare submissions with evidence', 'Stay in control of every decision']],
              ['For organisers', ['Keep past projects discoverable', 'Import galleries with source links', 'Help future teams build on prior work']],
            ].map(([who, items]) => (
              <article key={who as string} className="panel benefit-card">
                <h3>{who as string}</h3><ul>{(items as string[]).map((item) => <li key={item}>{item}</li>)}</ul>
              </article>
            ))}
          </div>
        </Section>

        <section className="landing-cta">
          <div><p className="eyebrow">YOUR NEXT BUILD STARTS HERE</p><h2>Build with context. Not guesswork.</h2><p>Check the idea, inspect the evidence and decide what makes your project worth building.</p></div>
          <Link className="btn btn-primary !px-5 !py-3" to={cta} state={{ from: '/app/check' }}>Start checking <span aria-hidden="true">↗</span></Link>
        </section>
      </main>
      <footer className="landing-footer">
        <span>HackVault · Know What’s Built. Build What’s Next.</span>
        <div className="flex flex-wrap gap-x-4 gap-y-2"><Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link><span>The bundled projects are fictional demo records.</span></div>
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
