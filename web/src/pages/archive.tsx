import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge, DemoTag, Disclaimer, Empty, ErrorBox, Meter, PageTitle, SourceLinks, Spinner, tone, useLoad } from '../ui';
import type { Match, Project } from '../../../shared/types';

interface Facets { domains: string[]; events: string[]; years: number[]; achievements: string[]; states: string[] }

export function Archive() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const set = (k: string, v: string) => setParams((p) => { v ? p.set(k, v) : p.delete(k); return p; }, { replace: true });
  useEffect(() => { const t = setTimeout(() => { if (q !== (params.get('q') ?? '')) set('q', q); }, 250); return () => clearTimeout(t); }, [q]);
  const facets = useLoad<Facets>('/facets').data;
  const { data, error, loading, reload } = useLoad<Project[]>(`/projects?${params}`);
  const select = (k: string, label: string, values: (string | number)[] = []) => (
    <label className="text-xs text-mist">{label}
      <select className="field mt-1" value={params.get(k) ?? ''} onChange={(e) => set(k, e.target.value)}>
        <option value="">All</option>{values.map((v) => <option key={v}>{v}</option>)}
      </select></label>
  );
  return (
    <>
      <PageTitle title="Winner Arena" sub="Explore indexed hackathon projects, learn from their approach and find ideas worth building on. Demo records are clearly labelled." />
      <section className="mx-auto mb-7 max-w-3xl text-center">
        <p className="eyebrow mb-3">THE PROJECT DISCOVERY ARENA</p>
        <div className="relative">
          <input className="field !rounded-2xl !border-sky-400/30 !bg-space-850/90 !py-4 !pl-12 text-base shadow-[0_18px_60px_rgba(14,165,233,.08)]" type="search" aria-label="Search projects" placeholder="Search ideas, problems, technologies or teams…" value={q} onChange={(e) => setQ(e.target.value)} />
          <svg className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-sky-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.8" cy="10.8" r="7.2"/><path d="m16.2 16.2 4.2 4.2"/></svg>
        </div>
        <p className="mt-2 text-xs text-mist">Search across indexed titles, problems, features and teams.</p>
      </section>
      <div className="panel mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        {select('domain', 'Domain', facets?.domains)}{select('event', 'Event', facets?.events)}{select('year', 'Year', facets?.years)}{select('achievement', 'Achievement', facets?.achievements)}{select('state', 'State', facets?.states)}
        <div className="flex items-center justify-between gap-3 text-xs text-mist sm:col-span-2 lg:col-span-4"><span role="status">{data ? `${data.length} project${data.length === 1 ? '' : 's'} found` : 'Searching the index…'}</span><button className="cursor-pointer underline hover:text-white" onClick={() => { setQ(''); setParams({}); }}>Clear filters</button></div>
      </div>
      {loading ? <Spinner /> : error ? <ErrorBox message={error} retry={reload} /> : data!.length === 0 ? <Empty title="No projects match">Try fewer filters or a different word.</Empty> :
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data!.map((p) => (
          <Link key={p.id} to={`/app/archive/${p.slug}`} className="group panel flex min-h-64 flex-col p-5 transition duration-200 ease-out hover:-translate-y-1 hover:!border-sky-400/50 hover:shadow-[0_18px_48px_rgba(14,165,233,.10)] focus-visible:-translate-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="chip">{p.domain}</span><DemoTag p={p}/></div>
            <h2 className="mt-4 text-lg font-semibold transition-colors group-hover:text-sky-300">{p.title}</h2>
            <p className="mt-2 line-clamp-3 text-sm leading-6 text-mist">{p.description}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">{p.tech.slice(0,4).map((t)=><span className="chip" key={t}>{t}</span>)}</div>
            <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4">
              <div className="min-w-0"><p className="truncate text-xs font-medium text-white">{p.event}</p><p className="mt-1 text-[11px] text-mist">{p.year} · {p.achievement}</p>{(p.college || p.city || p.state) && <p className="mt-1 line-clamp-1 text-[10px] text-mist">{[p.college, p.city, p.state].filter(Boolean).join(' · ')}</p>}</div>
              <span className="shrink-0 text-xs font-semibold text-sky-300 transition-transform group-hover:translate-x-1">Explore ↗</span>
            </div>
          </Link>
        ))}</div>}
    </>
  );
}

export function ProjectPage() {
  const { slug } = useParams();
  const { data: p, error, loading, reload } = useLoad<Project>(`/projects/${slug}`);
  if (loading) return <Spinner />;
  if (!p) return <ErrorBox message={error!} retry={reload} />;
  return (
    <>
      <Link className="text-sm text-mist underline" to="/app/archive">← Back to archive</Link>
      <div className="mt-3"><PageTitle title={p.title} sub={p.description} actions={<Link className="btn btn-primary" to={`/app/judge?project=${p.slug}`}>Find related projects</Link>} /></div>
      <div className="panel space-y-5 p-6">
        <div className="flex flex-wrap gap-2"><span className="chip">{p.domain}</span><DemoTag p={p} /></div>
        <dl className="grid gap-4 sm:grid-cols-2">
          {[['Problem statement', p.problem || 'Not reported in source'], ['Target audience', p.audience || 'Not reported in source'], ['Hackathon', p.event], ['Year', p.year], ['Achievement', p.achievement], ['Team', p.team || 'Not reported in source'], ['College', p.college || 'Not reported in source'], ['City', p.city || 'Not reported in source'], ['State', p.state || 'Not reported in source'], ['Source type', p.sourceType === 'github_claim' ? 'GitHub claim (not independently verified)' : p.sourceType || 'Not specified'], ['GitHub URL', p.githubUrl ?? 'Not provided'], ['Original source URL', p.sourceUrl ?? 'Not provided']].map(([k, v]) => (
            <div key={k} className="min-w-0"><dt className="text-xs text-mist">{k}</dt><dd className="text-sm break-words">{v}</dd></div>
          ))}
        </dl>
        <div><h2 className="mb-2 text-lg">Features</h2>{p.features.length ? <ul className="list-disc pl-5 text-sm">{p.features.map((f) => <li key={f}>{f}</li>)}</ul> : <p className="text-sm text-mist">A feature-by-feature list was not reported in the source.</p>}</div>
        <div><h2 className="mb-2 text-lg">Technology</h2>{p.tech.length ? <div className="flex flex-wrap gap-2">{p.tech.map((t) => <span key={t} className="chip">{t}</span>)}</div> : <p className="text-sm text-mist">Technology stack not reported in the source.</p>}</div>
        <SourceLinks p={p} />
      </div>
    </>
  );
}

export function Judge() {
  const [params, setParams] = useSearchParams();
  const slug = params.get('project');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(0);
  const [rubric, setRubric] = useState<Record<string, number>>({ problem:3, users:3, feasibility:3, prototype:3, impact:3, responsibility:3 });
  const rubricItems = [['problem','Problem clarity'],['users','User validation'],['feasibility','Technical feasibility'],['prototype','Working prototype'],['impact','Impact and measurement'],['responsibility','Privacy and responsible design']] as const;
  const rubricScore = (Object.values(rubric).reduce((a,b)=>a+b,0) / rubricItems.length).toFixed(1);
  const all = useLoad<Project[]>('/projects');
  const subject = useLoad<Project>(slug ? `/projects/${slug}` : null);
  const related = useLoad<{ matches: Match[]; mode: string }>(slug ? `/projects/${slug}/related` : null);
  useEffect(() => setPicked(0), [slug]);
  const needle = q.trim().toLowerCase();
  const hits = needle ? (all.data ?? []).filter((p) => `${p.title} ${p.problem} ${p.team} ${p.features.join(' ')}`.toLowerCase().includes(needle)).slice(0, 8) : [];
  const m = related.data?.matches[picked];
  const column = (p: Project, label: string) => (
    <div className="panel min-w-0 space-y-3 p-4">
      <p className="text-xs text-electric">{label}</p><h3 className="text-xl">{p.title}</h3>
      <div className="flex flex-wrap gap-2"><DemoTag p={p} /></div>
      <p className="text-xs text-mist">{p.event} · {p.year} · {p.achievement} · {p.team}</p>
      {[['Problem', p.problem], ['Audience', p.audience]].map(([k, v]) => <div key={k}><h4 className="text-xs text-mist">{k}</h4><p className="text-sm">{v}</p></div>)}
      <div><h4 className="text-xs text-mist">Features</h4><ul className="list-disc pl-5 text-sm">{p.features.map((f) => <li key={f}>{f}</li>)}</ul></div>
      <div><h4 className="text-xs text-mist">Technology</h4><p className="text-sm">{p.tech.join(', ')}</p></div>
      <SourceLinks p={p} />
    </div>
  );
  return (
    <>
      <PageTitle title="Judge View" sub="Pick a project to see related work side by side. This supports your judgement and never disqualifies anyone." />
      <input className="field" type="search" aria-label="Find a project to review" placeholder="Find a project by title, team, problem or feature" value={q} onChange={(e) => setQ(e.target.value)} />
      {needle && <ul className="panel mt-2 divide-y divide-line">{hits.length ? hits.map((p) => (
        <li key={p.id}><button className="w-full cursor-pointer px-4 py-2 text-left text-sm hover:bg-ink" onClick={() => { setParams({ project: p.slug }); setQ(''); }}>{p.title} <span className="text-xs text-mist">· {p.event}</span></button></li>
      )) : <li className="px-4 py-3 text-sm text-mist">{all.loading ? 'Loading…' : 'No project found'}</li>}</ul>}
      {all.error && <div className="mt-3"><ErrorBox message={all.error} retry={all.reload} /></div>}
      <div className="mt-4"><Disclaimer /></div>
      {!slug ? <div className="mt-4"><Empty title="Choose a project to review">Search above, or <Link className="underline" to="/app/archive">browse the archive</Link>. To assess an unpublished submission, run it through the <Link className="underline" to="/app/check">Idea Checker</Link>.</Empty></div>
        : subject.loading || related.loading ? <Spinner label="Finding related projects…" />
        : subject.error || related.error ? <div className="mt-4"><ErrorBox message={(subject.error || related.error)!} retry={() => { subject.reload(); related.reload(); }} /></div>
        : subject.data && m && <>
          <h2 className="mt-6 mb-2 text-lg">Related projects</h2>
          <div className="flex flex-wrap gap-2">{related.data!.matches.map((x, i) => (
            <button key={x.project.id} aria-pressed={picked === i} onClick={() => setPicked(i)} className={`btn btn-ghost ${picked === i ? '!border-violet !bg-ice' : ''}`}>{x.project.title} <span className="tabular-nums" style={{ color: tone[x.category] }}>{x.overall}</span></button>
          ))}</div>
          <section className="panel mt-4 p-5">
            <div className="flex flex-wrap items-center gap-3"><h2 className="text-lg">Evidence: {m.overall}/100</h2><Badge category={m.category} /></div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{m.evidence.map((e) => <li key={e}>{e}</li>)}</ul>
            {m.matchedFeatures.length > 0 && <p className="mt-2 text-sm text-mist">Feature pairs: {m.matchedFeatures.map((f) => `${f.mine} ↔ ${f.theirs}`).join('; ')}</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-4"><Meter label="Problem" value={m.scores.problem} /><Meter label="Features" value={m.scores.features} /><Meter label="Audience" value={m.scores.audience} /><Meter label="Technology" value={m.scores.tech} /></div>
          </section>
          <div className="mt-4 grid gap-4 md:grid-cols-2">{column(subject.data, 'Project under review')}{column(m.project, 'Related project')}</div>
          <section className="panel mt-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg">Human review rubric</h2><p className="text-xs text-mist">A consistent checklist for judges. This score is your own assessment, not an AI verdict.</p></div><div className="font-mono text-2xl font-semibold text-sky-300">{rubricScore}<span className="text-sm text-mist"> / 5</span></div></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">{rubricItems.map(([key,label])=><label key={key} className="rounded-xl border border-line bg-ink p-3 text-sm"><span className="flex justify-between gap-3"><b>{label}</b><span className="font-mono text-sky-300">{rubric[key]}/5</span></span><input className="mt-3 w-full accent-sky-400" type="range" min="1" max="5" step="1" value={rubric[key]} onChange={e=>setRubric(v=>({...v,[key]:Number(e.target.value)}))}/><span className="mt-1 flex justify-between text-[10px] text-mist"><span>Needs work</span><span>Excellent</span></span></label>)}</div>
            <p className="mt-3 text-xs text-mist">Use this as a discussion aid. It is not saved as an official result and must never be used as an automatic disqualification.</p>
          </section>
        </>}
    </>
  );
}
