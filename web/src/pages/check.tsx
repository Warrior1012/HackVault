import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { request } from '../backend';
import { Badge, DemoTag, Disclaimer, Empty, ErrorBox, fmt, Meter, PageTitle, ProjectCard, Radar, SourceLinks, Spectrum, Spinner, tone, useLoad } from '../ui';
import { emptyDraft, IdeaForm, toDraft, type Draft } from './form';
import { EXAMPLE } from './example';
import { CALIBRATION, THRESHOLDS, WEIGHTS } from '../../../shared/match';
import type { Coach, Idea, IdeaDetail, Report, Stats, Suggestion } from '../../../shared/types';

export function Dashboard() {
  const { data, error, loading, reload } = useLoad<Stats>('/stats');
  if (loading) return <Spinner />;
  if (!data) return <ErrorBox message={error!} retry={reload} />;
  const max = Math.max(...data.byDomain.map((d) => d.count), 1);
  return (
    <>
      <PageTitle title="Dashboard" actions={<Link className="btn btn-primary" to="/app/check">Check an idea</Link>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([['Indexed projects', data.projects, '/app/archive'], ['Hackathon events', data.events, '/app/archive'], ['Ideas checked', data.checks, '/app/check'], ['Saved ideas', data.savedIdeas, '/app/vault']] as const).map(([label, n, to]) => (
          <Link key={label} to={to} className="glass rise p-4 hover:!border-violet/70"><p className="text-xs text-mist">{label}</p><p className="mt-1 font-display text-3xl font-bold tabular-nums">{n}</p></Link>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="glass min-w-0 p-5">
          <h2 className="mb-3 text-lg">Recent searches</h2>
          {data.recentChecks.length === 0 ? <p className="text-sm text-mist">No checks yet. <Link className="underline" to="/app/check">Check your first idea</Link>.</p> :
            <ul className="divide-y divide-line">{data.recentChecks.map((c) => (
              <li key={c.id}><Link className="flex flex-wrap items-center justify-between gap-2 py-3 hover:text-violet-300" to={`/app/report/${c.id}`}>
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{c.title}</span><span className="text-xs text-mist">{fmt(c.createdAt)}</span></span>
                <span className="flex items-center gap-2"><b className="tabular-nums">{c.top}</b><Badge category={c.category} /></span>
              </Link></li>
            ))}</ul>}
        </section>
        <section className="glass min-w-0 p-5">
          <h2 className="mb-3 text-lg">Indexed projects by domain</h2>
          <div className="space-y-3">{data.byDomain.map((d) => (
            <Link key={d.domain} to={`/app/archive?domain=${encodeURIComponent(d.domain)}`} className="block hover:brightness-125">
              <div className="flex justify-between text-xs"><span>{d.domain}</span><span className="tabular-nums">{d.count}</span></div>
              <div className="mt-1 h-2 rounded-full bg-gradient-to-r from-violet to-electric" style={{ width: `${(d.count / max) * 100}%` }} />
            </Link>
          ))}</div>
          <h2 className="mt-6 mb-2 text-lg">Quick actions</h2>
          <div className="flex flex-wrap gap-2">
            <Link className="btn btn-ghost" to="/app/archive">Browse archive</Link><Link className="btn btn-ghost" to="/app/vault">Open vault</Link><Link className="btn btn-ghost" to="/app/judge">Judge view</Link>
          </div>
        </section>
      </div>
      <h2 className="mt-8 mb-3 text-lg">Recent project activity</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{data.recentProjects.slice(0, 3).map((p) => <ProjectCard key={p.id} p={p} />)}</div>
    </>
  );
}

const DRAFT_KEY = 'hv-draft';
export function Check() {
  const [draft, setDraft] = useState<Draft>(() => { try { return { ...emptyDraft, ...JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') }; } catch { return emptyDraft; } });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nav = useNavigate();
  useEffect(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage blocked */ } }, [draft]);
  const analyze = async (idea: Idea) => {
    setBusy(true); setError('');
    try { const r = await request<Report>('POST', '/checks', idea); nav(`/app/report/${r.id}`); }
    catch (e: any) { setError(e.message); setBusy(false); }
  };
  return (
    <>
      <PageTitle title="Idea Checker" sub="Your submission stays private. It is compared with the public index and is never added to it."
        actions={<><button className="btn btn-ghost" onClick={() => setDraft(toDraft(EXAMPLE))}>Load example</button><button className="btn btn-ghost" onClick={() => setDraft(emptyDraft)}>Clear</button></>} />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      <IdeaForm draft={draft} onChange={setDraft} onSubmit={analyze} busy={busy} submitLabel={busy ? 'Analyzing…' : 'Analyze idea'} />
      {busy && <Spinner label="Embedding your idea, searching the index and scoring matches…" />}
    </>
  );
}

const Tags = ({ label, items, color }: { label: string; items: string[]; color?: string }) => (
  <div><h4 className="mb-1 text-xs text-mist">{label}</h4>
    <div className="flex flex-wrap gap-1.5">{items.length ? items.map((x) => <span key={x} className="chip !text-snow" style={color ? { borderColor: color } : undefined}>{x}</span>) : <span className="text-xs text-mist">None</span>}</div></div>
);

const SECTIONS: [keyof Coach, string][] = [['differentiation', 'Differentiation'], ['missingFeatures', 'Missing features'], ['underservedAudiences', 'Audiences'], ['useCases', 'Use cases'], ['technical', 'Technical'], ['implementation', 'Real-world rollout']];
function CoachPanel({ report, onCoach }: { report: Report; onCoach(c: Coach): void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<keyof Coach>('differentiation');
  const run = async () => {
    setBusy(true); setError('');
    try { onCoach(await request<Coach>('POST', `/checks/${report.id}/coach`, {})); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };
  const c = report.coach;
  return (
    <section className="glass mt-6 p-5 sm:p-6" id="coach">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl">Gap Coach</h2><p className="text-sm text-mist">Ways to stand apart from these {report.matches.length} projects.</p></div>
        <button className="btn btn-primary" onClick={run} disabled={busy}>{busy ? 'Thinking…' : c ? 'Regenerate' : 'Get suggestions'}</button>
      </div>
      {error && <div className="mt-4"><ErrorBox message={error} retry={run} /></div>}
      {busy && <Spinner label="Comparing your idea with the retrieved projects…" />}
      {c && !busy && <>
        {c.notice && <p className="mt-4 text-xs text-partial">{c.notice}</p>}
        <div role="tablist" className="mt-3 flex flex-wrap gap-2">
          {SECTIONS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`chip cursor-pointer ${tab === k ? '!border-violet !bg-violet/25 !text-white' : ''}`}>{l} ({(c[k] as Suggestion[]).length})</button>)}
        </div>
        <ol className="mt-4 grid gap-3 md:grid-cols-2">
          {(c[tab] as Suggestion[]).map((s) => (
            <li key={s.title} className="rise rounded-xl bg-white/5 p-4">
              <h3 className="text-base">{s.title}</h3>
              <p className="mt-2 text-sm"><b className="text-violet-300">Why it matters. </b>{s.why}</p>
              <p className="mt-2 text-sm"><b className="text-blue-300">How to build it. </b>{s.how}</p>
              {s.basedOn.length > 0 && <p className="mt-2 text-xs text-mist">Compared against: {s.basedOn.join(', ')}</p>}
            </li>
          ))}
          {(c[tab] as Suggestion[]).length === 0 && <li className="text-sm text-mist">No gaps of this kind were found in the retrieved records.</li>}
        </ol>
      </>}
    </section>
  );
}

export function ReportPage() {
  const { id } = useParams();
  const { data: report, error, loading, reload, setData } = useLoad<Report>(`/checks/${id}`);
  const [picked, setPicked] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const nav = useNavigate();
  if (loading) return <Spinner label="Loading report…" />;
  if (!report) return <ErrorBox message={error!} retry={reload} />;
  const m = report.matches[picked];
  const top = report.matches[0];
  const save = async () => {
    setSaving(true); setSaveError('');
    try {
      const d = await request<IdeaDetail>('POST', '/ideas', { idea: report.idea, note: `Saved from originality report (top score ${top?.overall ?? 0})` });
      nav(`/app/vault/${d.id}`);
    } catch (e: any) { setSaveError(e.message); setSaving(false); }
  };
  const counts = (c: string) => report.matches.filter((x) => x.category === c).length;
  return (
    <>
      <PageTitle title={`Originality report: ${report.idea.title}`} sub={`${fmt(report.createdAt)} · ${report.mode === 'gemini' ? `Gemini embeddings (${report.model})` : 'Vocabulary matching (no Gemini)'}`}
        actions={<><Link className="btn btn-ghost" to="/app/check">Edit and re-check</Link><button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save to Idea Vault'}</button></>} />
      {saveError && <ErrorBox message={saveError} />}
      {report.notice && <p className="mb-3 text-sm text-partial">{report.notice}</p>}
      {report.mode === 'local' && <p className="mb-3 text-sm text-mist">This report compares wording, not meaning. A project that describes the same idea in different words can score low.</p>}
      <Disclaimer />
      {!m ? <div className="mt-4"><Empty title="No indexed projects to compare with" /></div> : <>
        <section className="glass mt-4 p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-xs text-mist">Closest indexed project</p><p className="font-display text-5xl font-bold tabular-nums" style={{ color: tone[top.category] }}>{top.overall}<span className="text-xl text-mist">/100</span></p></div>
            <p className="text-sm text-mist">{counts('Close Match')} close · {counts('Partial Match')} partial · {counts('Distant Match')} distant</p>
          </div>
          <Spectrum matches={report.matches} onPick={setPicked} picked={picked} />
        </section>
        <div className="mt-4 grid gap-4 lg:grid-cols-[17rem_1fr]">
          <ol className="space-y-2">{report.matches.map((x, i) => (
            <li key={x.project.id}><button onClick={() => setPicked(i)} aria-pressed={picked === i} className={`glass w-full cursor-pointer p-3 text-left ${picked === i ? '!border-violet' : ''}`}>
              <span className="flex justify-between gap-2 text-sm font-semibold"><span>{i + 1}. {x.project.title}</span><span className="tabular-nums" style={{ color: tone[x.category] }}>{x.overall}</span></span>
              <span className="text-xs text-mist">{x.category}</span>
            </button></li>
          ))}</ol>
          <article key={m.project.id} className="glass rise min-w-0 space-y-5 p-5 sm:p-6">
            <div>
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl">{m.project.title}</h2><Badge category={m.category} /><DemoTag p={m.project} /></div>
              <p className="mt-1 text-sm text-mist">{m.project.event} · {m.project.year} · {m.project.achievement} · {m.project.team}</p>
              <div className="mt-2"><SourceLinks p={m.project} /></div>
              <Link className="mt-1 inline-block text-sm text-violet-300 underline" to={`/app/archive/${m.project.slug}`}>Open project page</Link>
            </div>
            <div className="grid items-center gap-4 sm:grid-cols-2">
              <Radar scores={m.scores} color={tone[m.category]} />
              <div className="space-y-3">
                <Meter label="Problem statement overlap" value={m.scores.problem} /><Meter label="Target audience overlap" value={m.scores.audience} />
                <Meter label="Feature overlap" value={m.scores.features} /><Meter label="Technology overlap" value={m.scores.tech} />
                <Meter label={report.mode === 'gemini' ? 'Semantic similarity' : 'Vector similarity (wording)'} value={m.scores.semantic} color="var(--color-electric)" /><Meter label="Keyword coverage" value={m.scores.keyword} color="var(--color-electric)" />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {([['Your problem', report.idea.problem, 'Their problem', m.project.problem], ['Your audience', report.idea.audience, 'Their audience', m.project.audience]] as const).flatMap(([a, av, b, bv]) =>
                [<div key={a} className="rounded-xl bg-white/5 p-3 text-sm"><h4 className="text-xs text-violet-300">{a}</h4>{av}</div>, <div key={b} className="rounded-xl bg-white/5 p-3 text-sm"><h4 className="text-xs text-blue-300">{b}</h4>{bv}</div>])}
            </div>
            <div><h3 className="mb-2 text-base">Overlapping features</h3>
              {m.matchedFeatures.length === 0 ? <p className="text-sm text-mist">No close feature pairs.</p> :
                <ul className="space-y-1 text-sm">{m.matchedFeatures.map((f) => <li key={f.mine} className="flex flex-wrap justify-between gap-2 rounded-lg bg-white/5 px-3 py-2"><span>{f.mine} ↔ {f.theirs}</span><span className="tabular-nums text-mist">{f.score}%</span></li>)}</ul>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Tags label="Features only in yours" items={m.onlyMine} color="var(--color-violet)" /><Tags label="Features only in theirs" items={m.onlyTheirs} color="var(--color-electric)" />
              <Tags label="Shared technology" items={m.sharedTech} /><Tags label="Technology only in yours / theirs" items={[...m.onlyMineTech.map((t) => `Yours: ${t}`), ...m.onlyTheirsTech.map((t) => `Theirs: ${t}`)]} />
            </div>
            <div><h3 className="mb-1 text-base">Why it matched</h3><ul className="list-disc space-y-1 pl-5 text-sm text-mist">{m.evidence.map((e) => <li key={e}>{e}</li>)}</ul></div>
          </article>
        </div>
        <details className="glass mt-4 p-4 text-sm"><summary className="cursor-pointer font-semibold">How the score is calculated</summary>
          <p className="mt-2 text-mist">Weighted sum: {Object.entries(WEIGHTS).map(([k, v]) => `${k} ${v * 100}%`).join(', ')}. Vector cosine is rescaled from {CALIBRATION[report.mode].floor}–{CALIBRATION[report.mode].ceil} to 0–100 (this match: {m.cosine}). Close is {THRESHOLDS.close}+, Partial is {THRESHOLDS.partial}–{THRESHOLDS.close - 1}. These weights and cut-offs were set by hand and have not been validated against human judgements.</p>
        </details>
        <CoachPanel report={report} onCoach={(coach) => setData({ ...report, coach })} />
      </>}
    </>
  );
}
