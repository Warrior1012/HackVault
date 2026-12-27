import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, REGIONS, type GlobePin, type GlobeStatus } from '../globe';
import { siteForProject } from '../geo';
import { Badge, ErrorBox, fmt, Spinner, tone, useLoad } from '../ui';
import type { Match, Project, Stats } from '../../../shared/types';

const STATUS: Record<GlobeStatus, [string, string]> = {
  live: ['bg-emerald-400 animate-pulse', 'Live orbit'], paused: ['bg-amber-400', 'Orbit paused, inspecting'], locked: ['bg-sky-400', 'Region locked'],
};
const COLORS = { Close: '#fb7185', Partial: '#fbbf24', Distant: '#34d399', event: '#fb7185' };

export function Dashboard() {
  const stats = useLoad<Stats>('/stats');
  const projects = useLoad<Project[]>('/projects');
  const [region, setRegion] = useState('global');
  const [domain, setDomain] = useState('All');
  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<GlobeStatus>('live');

  const domains = useMemo(() => ['All', ...new Set((projects.data ?? []).map((p) => p.domain))], [projects.data]);
  const byEvent = useMemo(() => {
    const m = new Map<string, Project[]>();
    (projects.data ?? []).filter((p) => domain === 'All' || p.domain === domain).forEach((p) => {
      const key = p.event + '::' + (p.state || 'demo');
      m.set(key, [...(m.get(key) ?? []), p]);
    });
    return m;
  }, [projects.data, domain]);
  const pins = useMemo<GlobePin[]>(() => [...byEvent.entries()].flatMap(([key, list]) => {
    const s = siteForProject(list[0]);
    return s ? [{ id: key, lat: s.lat, lon: s.lon, color: COLORS.event, title: list[0].event,
      sub: [s.city, s.state, `${list.length} project${list.length === 1 ? '' : 's'}`].filter(Boolean).join(' · '),
      badge: list[0].isDemo ? 'Demo event' : 'Imported records' }] : [];
  }), [byEvent]);
  const unplaced = [...byEvent.entries()].filter(([, list]) => !siteForProject(list[0])).reduce((n, [, l]) => n + l.length, 0);
  const sel = picked ? byEvent.get(picked) : undefined;
  const site = sel ? siteForProject(sel[0]) : undefined;
  const selectedEvent = sel?.[0]?.event;

  return (
    <section className="relative h-[calc(100vh-53px)] w-full overflow-hidden bg-ink lg:h-screen">
      <Globe pins={pins} region={region} onPick={(p) => setPicked(p.id)} onStatus={setStatus} label="Globe of indexed hackathon events" />

      <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2.5">
        <select aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value)} className="glass cursor-pointer py-2.5 pr-8 pl-4 text-sm font-medium text-slate-200 focus:outline-none">
          {Object.entries(REGIONS).map(([k, r]) => <option key={k} value={k} className="bg-space-850">{r.label}</option>)}
        </select>
        {region !== 'global' && <button className="glass px-3.5 py-2.5 text-xs font-semibold text-sky-300 hover:bg-ice" onClick={() => { setRegion('global'); setPicked(null); }}>Reset orbit</button>}
        <Link to="/app/check" className="glass px-4 py-2.5 text-xs font-semibold text-white hover:bg-ice">+ Check idea</Link>
      </div>

      {stats.data && (
        <dl className="glass absolute top-4 right-4 z-10 hidden gap-5 px-4 py-2.5 text-xs sm:flex">
          {([['Projects', stats.data.projects], ['Events', stats.data.events], ['Ideas checked', stats.data.checks], ['Saved ideas', stats.data.savedIdeas]] as const).map(([k, v]) => (
            <div key={k}><dt className="text-[10px] text-mist uppercase">{k}</dt><dd className="font-mono text-base font-semibold text-white tabular-nums">{v}</dd></div>
          ))}
        </dl>
      )}

      <div className="absolute bottom-4 left-4 z-20 flex max-w-[calc(100%-2rem)] flex-wrap items-center gap-2">
        <div className="glass flex items-center gap-2 px-3 py-2 font-mono text-[11px]"><span className={`size-2 rounded-full ${STATUS[status][0]}`} />{STATUS[status][1]}</div>
        <div className="glass flex max-w-full gap-1 overflow-x-auto p-1">
          {domains.map((d) => <button key={d} aria-pressed={domain === d} onClick={() => setDomain(d)} className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-semibold ${domain === d ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`}>{d}</button>)}
        </div>
      </div>

      {!picked && stats.data && stats.data.recentChecks.length > 0 && (
        <div className="glass absolute right-4 bottom-10 z-10 hidden w-72 p-3 md:block">
          <p className="eyebrow mb-1">Recent checks</p>
          <ul className="divide-y divide-line">{stats.data.recentChecks.slice(0, 3).map((c) => (
            <li key={c.id}><Link to={`/app/report/${c.id}`} className="flex items-center justify-between gap-2 py-1.5 text-xs hover:text-electric"><span className="min-w-0 truncate">{c.title}<span className="block text-[10px] text-mist">{fmt(c.createdAt)}</span></span><b className="tabular-nums" style={{ color: tone[c.category] }}>{c.top}</b></Link></li>
          ))}</ul>
        </div>
      )}
      <p className="pointer-events-none absolute right-4 bottom-3 z-10 hidden max-w-sm text-right font-mono text-[10px] text-slate-500 md:block">Demo pins are illustrative. Imported India records use approximate state-capital map anchors; reported cities are shown in details.</p>

      {(projects.loading || stats.loading) && <div className="absolute inset-0 z-10 grid place-items-center"><Spinner label="Loading the index…" /></div>}
      {(projects.error || stats.error) && <div className="absolute top-20 left-4 z-20 max-w-md"><ErrorBox message={(projects.error || stats.error)!} retry={() => { projects.reload(); stats.reload(); }} /></div>}

      <aside aria-label="Event details" className={`glass absolute top-4 right-4 bottom-4 z-30 w-[calc(100vw-2rem)] overflow-y-auto p-5 transition-transform duration-300 sm:w-[390px] ${sel ? '' : 'translate-x-[120%]'}`}>
        {sel && picked && site && <>
          <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
            <div><span className="chip !border-rose-400/40 !text-rose-300">{sel[0].isDemo ? 'Demo event' : 'Event'}</span>
              <h2 className="mt-2 text-lg leading-snug">{selectedEvent}</h2><p className="font-mono text-xs text-mist">{site.city}{site.state ? ' · ' + site.state : ''} ({site.lat.toFixed(2)}, {site.lon.toFixed(2)})</p></div>
            <button className="btn btn-ghost !px-2.5 !py-1.5" onClick={() => setPicked(null)} aria-label="Close details">Close</button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-lg bg-ink p-3"><p className="text-[10px] text-mist uppercase">Years</p><p className="mt-0.5 font-semibold text-white">{[...new Set(sel.map((p) => p.year))].sort().join(', ')}</p></div>
            <div className="rounded-lg bg-ink p-3"><p className="text-[10px] text-mist uppercase">Indexed projects</p><p className="mt-0.5 font-semibold text-emerald-400">{sel.length}</p></div>
          </div>
          {sel[0].isDemo ? <p className="mt-3 text-xs text-mist">This event and its location are fictional demo data.</p> : <p className="mt-3 text-xs text-mist">Map marker is an approximate state-capital anchor. City and college are retained per project where reported.</p>}
          <h3 className="eyebrow mt-5 mb-2 !text-mist">Projects at this event</h3>
          <ul className="space-y-2">{sel.map((p) => (
            <li key={p.id}><Link to={`/app/archive/${p.slug}`} className="block rounded-lg border border-line bg-ink p-3 hover:border-sky-400/50">
              <span className="flex justify-between gap-2 text-sm font-semibold text-white"><span>{p.title}</span><span className="font-mono text-xs text-mist">{p.year}</span></span>
              <span className="text-xs text-mist">{p.domain} · {p.achievement}</span></Link></li>
          ))}</ul>
        </>}
      </aside>
      {unplaced > 0 && <p className="glass absolute top-20 left-4 z-10 px-3 py-1.5 text-xs text-mist">{unplaced} project{unplaced === 1 ? '' : 's'} have no map location yet.</p>}
    </section>
  );
}

/** Matched-only globe for the originality report. */
export function MatchGlobe({ matches, picked, onPick }: { matches: Match[]; picked: number; onPick(i: number): void }) {
  const pins = useMemo<GlobePin[]>(() => matches.flatMap((m, i) => {
    const s = siteForProject(m.project);
    return s ? [{ id: m.project.id, lat: s.lat, lon: s.lon, color: COLORS[m.category.split(' ')[0] as 'Close'], title: `${i + 1}. ${m.project.title}`, sub: `${s.city}${s.state ? ' · ' + s.state : ''} · similarity ${m.overall}`, badge: m.category }] : [];
  }), [matches]);
  const focus = pins.find((p) => p.id === matches[picked]?.project.id) ?? null;
  return (
    <section className="panel grid items-center gap-6 p-5 sm:p-6 lg:grid-cols-12">
      <div className="space-y-3 lg:col-span-5">
        <p className="eyebrow">Where similar projects were built</p>
        <h2 className="text-lg">Locations of the matched projects</h2>
        <p className="text-xs leading-relaxed text-mist">The globe maps only the {matches.length} projects matched to your idea. Imported Indian records use approximate state-capital anchors; select a match to inspect its reported city. Drag to rotate.</p>
        {matches.some((m) => m.project.isDemo) && <p className="rounded-lg border border-line bg-ink p-3 text-[11px] text-mist">Matched records are fictional demo projects, so the cities are placeholders.</p>}
        {pins.length < matches.length && <p className="text-[11px] text-mist">{matches.length - pins.length} match{matches.length - pins.length === 1 ? ' has' : 'es have'} no map location.</p>}
      </div>
      <div className="relative h-[300px] overflow-hidden rounded-xl border border-line sm:h-[330px] lg:col-span-7">
        <Globe mode="mini" pins={pins} focus={focus} onPick={(p) => onPick(Math.max(0, matches.findIndex((m) => m.project.id === p.id)))} label="Globe of matched projects" />
      </div>
    </section>
  );
}
