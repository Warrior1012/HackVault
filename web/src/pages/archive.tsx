import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge, DemoTag, Disclaimer, Empty, ErrorBox, Meter, PageTitle, ProjectCard, SourceLinks, Spinner, tone, useLoad } from '../ui';
import type { Match, Project } from '../../../shared/types';

interface Facets { domains: string[]; events: string[]; years: number[]; achievements: string[] }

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
      <PageTitle title="Winner Archive" sub="Hackathon projects in the index. Bundled records are fictional and labelled DEMO." />
      <div className="glass mb-5 space-y-3 p-4">
        <input className="field" type="search" aria-label="Search projects" placeholder="Search title, problem, feature or team" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {select('domain', 'Domain', facets?.domains)}{select('event', 'Event', facets?.events)}{select('year', 'Year', facets?.years)}{select('achievement', 'Achievement', facets?.achievements)}
        </div>
        <div className="flex justify-between text-xs text-mist"><span role="status">{data ? `${data.length} project${data.length === 1 ? '' : 's'}` : ''}</span>
          <button className="cursor-pointer underline" onClick={() => { setQ(''); setParams({}); }}>Clear filters</button></div>
      </div>
      {loading ? <Spinner /> : error ? <ErrorBox message={error} retry={reload} /> : data!.length === 0 ? <Empty title="No projects match">Try fewer filters or a different word.</Empty> :
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{data!.map((p) => <ProjectCard key={p.id} p={p} />)}</div>}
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
      <div className="glass space-y-5 p-6">
        <div className="flex flex-wrap gap-2"><span className="chip">{p.domain}</span><DemoTag p={p} /></div>
        <dl className="grid gap-4 sm:grid-cols-2">
          {[['Problem statement', p.problem], ['Target audience', p.audience], ['Hackathon', p.event], ['Year', p.year], ['Achievement', p.achievement], ['Team', p.team], ['GitHub URL', p.githubUrl ?? 'Not provided'], ['Original source URL', p.sourceUrl ?? 'Not provided']].map(([k, v]) => (
            <div key={k} className="min-w-0"><dt className="text-xs text-mist">{k}</dt><dd className="text-sm break-words">{v}</dd></div>
          ))}
        </dl>
        <div><h2 className="mb-2 text-lg">Features</h2><ul className="list-disc pl-5 text-sm">{p.features.map((f) => <li key={f}>{f}</li>)}</ul></div>
        <div className="flex flex-wrap gap-2">{p.tech.map((t) => <span key={t} className="chip">{t}</span>)}</div>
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
  const all = useLoad<Project[]>('/projects');
  const subject = useLoad<Project>(slug ? `/projects/${slug}` : null);
  const related = useLoad<{ matches: Match[]; mode: string }>(slug ? `/projects/${slug}/related` : null);
  useEffect(() => setPicked(0), [slug]);
  const needle = q.trim().toLowerCase();
  const hits = needle ? (all.data ?? []).filter((p) => `${p.title} ${p.problem} ${p.team} ${p.features.join(' ')}`.toLowerCase().includes(needle)).slice(0, 8) : [];
  const m = related.data?.matches[picked];
  const column = (p: Project, label: string) => (
    <div className="glass min-w-0 space-y-3 p-4">
      <p className="text-xs text-violet-300">{label}</p><h3 className="text-xl">{p.title}</h3>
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
      {needle && <ul className="glass mt-2 divide-y divide-line">{hits.length ? hits.map((p) => (
        <li key={p.id}><button className="w-full cursor-pointer px-4 py-2 text-left text-sm hover:bg-white/5" onClick={() => { setParams({ project: p.slug }); setQ(''); }}>{p.title} <span className="text-xs text-mist">· {p.event}</span></button></li>
      )) : <li className="px-4 py-3 text-sm text-mist">{all.loading ? 'Loading…' : 'No project found'}</li>}</ul>}
      {all.error && <div className="mt-3"><ErrorBox message={all.error} retry={all.reload} /></div>}
      <div className="mt-4"><Disclaimer /></div>
      {!slug ? <div className="mt-4"><Empty title="Choose a project to review">Search above, or <Link className="underline" to="/app/archive">browse the archive</Link>. To assess an unpublished submission, run it through the <Link className="underline" to="/app/check">Idea Checker</Link>.</Empty></div>
        : subject.loading || related.loading ? <Spinner label="Finding related projects…" />
        : subject.error || related.error ? <div className="mt-4"><ErrorBox message={(subject.error || related.error)!} retry={() => { subject.reload(); related.reload(); }} /></div>
        : subject.data && m && <>
          <h2 className="mt-6 mb-2 text-lg">Related projects</h2>
          <div className="flex flex-wrap gap-2">{related.data!.matches.map((x, i) => (
            <button key={x.project.id} aria-pressed={picked === i} onClick={() => setPicked(i)} className={`btn btn-ghost ${picked === i ? '!border-violet !bg-violet/20' : ''}`}>{x.project.title} <span className="tabular-nums" style={{ color: tone[x.category] }}>{x.overall}</span></button>
          ))}</div>
          <section className="glass mt-4 p-5">
            <div className="flex flex-wrap items-center gap-3"><h2 className="text-lg">Evidence: {m.overall}/100</h2><Badge category={m.category} /></div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{m.evidence.map((e) => <li key={e}>{e}</li>)}</ul>
            {m.matchedFeatures.length > 0 && <p className="mt-2 text-sm text-mist">Feature pairs: {m.matchedFeatures.map((f) => `${f.mine} ↔ ${f.theirs}`).join('; ')}</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-4"><Meter label="Problem" value={m.scores.problem} /><Meter label="Features" value={m.scores.features} /><Meter label="Audience" value={m.scores.audience} /><Meter label="Technology" value={m.scores.tech} /></div>
          </section>
          <div className="mt-4 grid gap-4 md:grid-cols-2">{column(subject.data, 'Project under review')}{column(m.project, 'Related project')}</div>
        </>}
    </>
  );
}
