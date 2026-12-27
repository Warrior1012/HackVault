import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { request } from './backend';
import type { Category, Match, Project } from '../../shared/types';
import { THRESHOLDS } from '../../shared/match';

export function useLoad<T>(path: string | null) {
  const [state, set] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: !!path });
  const load = useCallback(() => {
    if (!path) return set({ loading: false });
    let live = true;
    set({ loading: true });
    request<T>('GET', path).then((data) => live && set({ data, loading: false }), (e) => live && set({ error: e.message, loading: false }));
    return () => { live = false; };
  }, [path]);
  useEffect(() => load(), [load]);
  return { ...state, reload: load, setData: (data: T) => set({ data, loading: false }) };
}
export const Spinner = ({ label = 'Loading…' }: { label?: string }) => (
  <div role="status" className="flex items-center gap-3 py-8 text-mist"><span className="size-5 animate-spin rounded-full border-2 border-electric border-t-transparent" />{label}</div>
);
/** Shared Bixu brand mark, sourced from the user's Skyfall mascot image. */
export const BixuAvatar = ({ small = false }: { small?: boolean }) => (
  <div
    className={`relative grid shrink-0 place-items-center overflow-hidden rounded-2xl border border-sky-300/40 bg-[#06111f] shadow-[0_0_22px_rgba(34,211,238,0.14)] ${small ? 'size-9' : 'size-20'}`}
    aria-label="Bixu assistant"
  >
    <img
      src="/bixu-mascot.png"
      alt="Bixu, HackVault's robot assistant"
      className="h-full w-full object-cover"
      loading="lazy"
      decoding="async"
    />
  </div>
);
export const ErrorBox = ({ message, retry }: { message: string; retry?: () => void }) => (
  <div role="alert" className="panel flex flex-wrap items-center justify-between gap-3 !border-close/50 p-4 text-sm text-close">
    <span>{message}</span>{retry && <button className="btn btn-ghost" onClick={retry}>Try again</button>}
  </div>
);
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="panel p-8 text-center"><h3 className="text-lg">{title}</h3><div className="mt-2 flex flex-col items-center gap-3 text-sm text-mist">{children}</div></div>
);
export const PageTitle = ({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0"><h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>{sub && <p className="mt-1 max-w-2xl text-sm text-mist">{sub}</p>}</div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>
);
export const fmt = (d: string) => new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const tone: Record<Category, string> = { 'Close Match': 'var(--color-close)', 'Partial Match': 'var(--color-partial)', 'Distant Match': 'var(--color-distant)' };
export const Badge = ({ category }: { category: Category }) => (
  <span className="chip" style={{ color: tone[category], borderColor: tone[category] }}>{category}</span>
);
export const DemoTag = ({ p }: { p: Project }) => p.isDemo
  ? <span className="chip !border-violet !text-electric">DEMO record</span>
  : <span className="chip">{p.achievement === 'Unverified submission' ? 'User-submitted, unverified' : 'Imported record'}</span>;

export const SourceLinks = ({ p }: { p: Project }) => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
    {p.sourceUrl && <a className="text-electric underline" href={p.sourceUrl} target="_blank" rel="noreferrer">Original source ↗</a>}
    {p.githubUrl && <a className="text-electric underline" href={p.githubUrl} target="_blank" rel="noreferrer">GitHub ↗</a>}
    {p.isDemo && <span className="text-xs text-mist">Placeholder links: this project is fictional</span>}
    {!p.sourceUrl && !p.githubUrl && <span className="text-xs text-mist">No external source provided</span>}
  </div>
);
export const AwardStatus = ({ p }: { p: Project }) => (
  <span className="chip">{p.isDemo ? 'Demo, not a real award' : 'Unverified'}</span>
);
export const ProjectTable = ({ projects }: { projects: Project[] }) => (
  <div className="panel overflow-x-auto"><table className="table min-w-[46rem]">
    <thead><tr>{['Project', 'Event', 'Year', 'Domain', 'Achievement', 'Source'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
    <tbody>{projects.map((p) => (
      <tr key={p.id} className="hover:bg-ink">
        <td className="max-w-xs"><Link className="font-medium text-electric hover:underline" to={`/app/archive/${p.slug}`}>{p.title}</Link><p className="line-clamp-1 text-xs text-mist">{p.problem}</p></td>
        <td>{p.event}</td><td className="tabular-nums">{p.year}</td><td>{p.domain}</td>
        <td>{p.achievement}<div><AwardStatus p={p} /></div></td>
        <td>{!p.isDemo && p.sourceUrl ? <a className="text-electric underline" href={p.sourceUrl} target="_blank" rel="noreferrer">Source ↗</a> : <span className="text-xs text-mist">{p.isDemo ? 'Fictional' : 'None'}</span>}</td>
      </tr>
    ))}</tbody>
  </table></div>
);
/** The similarity spectrum: every match placed on one 0–100 scale. */
export function Spectrum({ matches, onPick, picked }: { matches: Match[]; onPick?: (i: number) => void; picked?: number }) {
  const zones: [number, number, string, string][] = [[0, THRESHOLDS.partial, 'Distant', 'var(--color-distant)'], [THRESHOLDS.partial, THRESHOLDS.close, 'Partial', 'var(--color-partial)'], [THRESHOLDS.close, 100, 'Close', 'var(--color-close)']];
  return (
    <div>
      <div className="relative mx-3 h-16">
        <div className="absolute inset-x-0 top-7 flex h-2 overflow-hidden rounded-full">
          {zones.map(([a, b, n, c]) => <span key={n} style={{ width: `${b - a}%`, background: c, opacity: 0.45 }} />)}
        </div>
        {matches.map((m, i) => (
          <button key={m.project.id} type="button" onClick={() => onPick?.(i)} title={`${m.project.title}: ${m.overall}`} aria-label={`${m.project.title}, similarity ${m.overall}`}
            className="absolute grid size-7 -translate-x-1/2 cursor-pointer place-items-center rounded-full border-2 text-xs font-bold text-white transition hover:scale-110"
            style={{ left: `${m.overall}%`, top: i % 2 ? 30 : 6, background: tone[m.category], borderColor: picked === i ? '#fff' : '#030508', zIndex: picked === i ? 5 : 4 - i }}>{i + 1}</button>
        ))}
      </div>
      <div className="mx-3 flex text-xs text-mist">{zones.map(([a, b, n]) => <span key={n} style={{ width: `${b - a}%` }}>{n} {a}–{b}</span>)}</div>
    </div>
  );
}
export const Meter = ({ label, value, color = 'var(--color-violet)' }: { label: string; value: number; color?: string }) => (
  <div>
    <div className="flex justify-between gap-2 text-xs"><span className="text-mist">{label}</span><span className="tabular-nums">{value}%</span></div>
    <div className="mt-1 h-1.5 rounded-full bg-black/60"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${value}%`, background: color }} /></div>
  </div>
);
export function Radar({ scores, color }: { scores: Match['scores']; color: string }) {
  const keys = ['semantic', 'keyword', 'problem', 'features', 'audience', 'tech'] as const;
  const at = (i: number, r: number) => { const a = (Math.PI * 2 * i) / keys.length - Math.PI / 2; return [130 + Math.cos(a) * r, 105 + Math.sin(a) * r]; };
  const poly = (f: (k: (typeof keys)[number]) => number) => keys.map((k, i) => at(i, f(k)).join(',')).join(' ');
  return (
    <svg viewBox="0 0 260 210" className="mx-auto w-full max-w-xs" role="img" aria-label={keys.map((k) => `${k} ${scores[k]}%`).join(', ')}>
      {[25, 50, 75].map((r) => <polygon key={r} points={poly(() => r)} fill="none" stroke="#1e293b" />)}
      <polygon points={poly((k) => scores[k] * 0.75)} fill={color} fillOpacity="0.28" stroke={color} strokeWidth="2" />
      {keys.map((k, i) => { const [x, y] = at(i, 90); return <text key={k} x={x} y={y + 4} textAnchor="middle" fontSize="11" fill="#94a3b8">{k}</text>; })}
    </svg>
  );
}
export const Disclaimer = () => (
  <p className="rounded-md border border-partial/40 bg-partial/10 p-4 text-sm text-snow">
    <strong>Similarity is not proof of plagiarism or ownership.</strong> Scores compare text in the records HackVault has indexed. Many teams solve the same problem independently, and a low score does not mean nobody has built this. Check the original sources and use human judgement.
  </p>
);
