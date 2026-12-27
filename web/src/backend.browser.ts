// Browser-only preview: the same matching and coaching code, with localStorage instead of Node + PostgreSQL.
import { SEED, slugify } from '../../shared/seed';
import { asIdea, corpusIdf, ideaText, projectText, rankMatches } from '../../shared/match';
import { localEmbed } from '../../shared/text';
import { ruleCoach } from '../../shared/coach';
import { ideaSchema, memberSchema } from '../../shared/schemas';
import type { Doc, Idea, IdeaDetail, Member, Project, Report, Version } from '../../shared/types';

export const isPreview = true;
export class ApiError extends Error {
  constructor(message: string, public status: number, public fields: Record<string, string> = {}) { super(message); }
}
export const setTokenSource = (_fn: () => Promise<string | null>) => {};

type Stored = Omit<IdeaDetail, 'documents'> & { documents: (Doc & { data: string })[] };
interface State { checks: Report[]; ideas: Stored[] }
const KEY = 'hv-preview';
let state: State = { checks: [], ideas: [] };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* start empty */ }
const persist = () => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { /* storage full or blocked: data lasts until the page closes */ }
};

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const hex = async (b: BufferSource) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
const USER = { id: 'preview', email: null, name: 'Demo Builder' };

const published = (): Project[] => state.ideas.filter((i) => i.publishedSlug).map((i) => {
  const c = i.versions[0].content;
  return { id: i.publishedSlug!, slug: i.publishedSlug!, title: c.title, description: c.solution, problem: c.problem, audience: c.audience, features: c.features,
    tech: c.tech, domain: c.domain, event: 'Community submissions', year: new Date(i.consentAt!).getFullYear(), achievement: 'Unverified submission',
    team: USER.name, githubUrl: null, sourceUrl: null, isDemo: false };
});
const projects = () => [...published(), ...SEED];
const match = (idea: Idea, excludeId = '') => {
  const all = projects();
  return rankMatches(idea, localEmbed(ideaText(idea)), all.filter((p) => p.id !== excludeId).map((project) => ({ project, vec: localEmbed(projectText(project)) })), 'local', corpusIdf(all));
};
const found = <T>(v: T | undefined, what: string): T => { if (!v) throw new ApiError(`${what} not found`, 404); return v; };
const parse = <T>(r: { success: boolean; data?: T; error?: { issues: { message: string }[] } }): T => {
  if (!r.success) throw new ApiError(r.error!.issues[0].message, 400);
  return r.data!;
};
const view = (i: Stored): IdeaDetail => ({ ...i, documents: i.documents.map(({ data: _, ...d }) => d) });
const version = async (content: Idea, n: number, note: string): Promise<Version> =>
  ({ id: uid(), version: n, content, note, createdAt: now(), contentHash: await hex(new TextEncoder().encode(JSON.stringify(content))) });
const bytesOf = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));

async function route(method: string, url: URL, body: any): Promise<unknown> {
  const [root, id, sub, subId] = url.pathname.split('/').filter(Boolean);
  if (root === 'config') return { auth: 'demo', ai: 'local', model: 'vocabulary matching', database: 'browser' };
  if (root === 'me') return USER;
  if (root === 'auth') return { token: 'preview', user: USER };
  if (root === 'facets') {
    const all = projects();
    const uniq = <T>(f: (p: Project) => T) => [...new Set(all.map(f))].sort();
    return { domains: uniq((p) => p.domain), events: uniq((p) => p.event), years: uniq((p) => p.year).reverse(), achievements: uniq((p) => p.achievement) };
  }
  if (root === 'projects') {
    if (id) {
      const p = found(projects().find((x) => x.slug === id), 'Project');
      return sub === 'related' ? { matches: match(asIdea(p), p.id), mode: 'local' } : p;
    }
    const f = Object.fromEntries(url.searchParams);
    const q = (f.q ?? '').trim().toLowerCase();
    return projects().filter((p) => (!q || `${projectText(p)} ${p.team} ${p.tech.join(' ')}`.toLowerCase().includes(q)) &&
      (!f.domain || p.domain === f.domain) && (!f.event || p.event === f.event) && (!f.year || String(p.year) === f.year) && (!f.achievement || p.achievement === f.achievement))
      .sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));
  }
  if (root === 'stats') {
    const all = projects();
    const counts = new Map<string, number>();
    for (const p of all) counts.set(p.domain, (counts.get(p.domain) ?? 0) + 1);
    return { projects: all.length, events: new Set(all.map((p) => p.event)).size, checks: state.checks.length, savedIdeas: state.ideas.length,
      byDomain: [...counts].map(([domain, count]) => ({ domain, count })).sort((a, b) => b.count - a.count),
      recentProjects: [...published(), ...[...SEED].sort((a, b) => b.year - a.year || a.title.localeCompare(b.title))].slice(0, 5),
      recentChecks: state.checks.slice(0, 5).map((c) => ({ id: c.id, title: c.idea.title, top: c.matches[0].overall, category: c.matches[0].category, createdAt: c.createdAt })) };
  }
  if (root === 'checks') {
    if (!id) {
      const idea = parse(ideaSchema.safeParse(body));
      const report: Report = { id: uid(), idea, matches: match(idea), mode: 'local', model: 'local-hash-v1', createdAt: now() };
      state.checks = [report, ...state.checks].slice(0, 25);
      return report;
    }
    const c = found(state.checks.find((x) => x.id === id), 'Report');
    return sub === 'coach' ? (c.coach = ruleCoach(c.idea, c.matches)) : c;
  }
  if (root === 'documents') {
    const i = found(state.ideas.find((x) => x.documents.some((d) => d.id === id)), 'Document');
    const d = i.documents.find((x) => x.id === id)!;
    if (method === 'DELETE') { i.documents = i.documents.filter((x) => x !== d); return view(i); }
    const actual = await hex(body instanceof Blob ? await body.arrayBuffer() : bytesOf(d.data));
    return { match: actual === d.sha256, expected: d.sha256, actual };
  }
  if (root === 'ideas') {
    if (!id) {
      if (method === 'GET') return state.ideas.map((i) => ({ id: i.id, title: i.title, domain: i.versions[0].content.domain, versions: i.versions.length,
        documents: i.documents.length, updatedAt: i.updatedAt, published: !!i.publishedSlug })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const idea = parse(ideaSchema.safeParse(body.idea));
      const made: Stored = { id: uid(), title: idea.title, createdAt: now(), updatedAt: now(), publishedSlug: null, consentAt: null,
        versions: [await version(idea, 1, body.note || 'First saved version')], members: [], documents: [] };
      state.ideas.unshift(made);
      return view(made);
    }
    const i = found(state.ideas.find((x) => x.id === id), 'Idea');
    if (method === 'GET') return view(i);
    if (sub === 'versions') {
      const idea = parse(ideaSchema.safeParse(body.idea));
      i.versions.unshift(await version(idea, i.versions[0].version + 1, body.note || 'Updated'));
      i.title = idea.title;
    } else if (sub === 'members') {
      if (method === 'DELETE') i.members = i.members.filter((m) => m.id !== subId);
      else i.members.push({ id: uid(), ...parse(memberSchema.safeParse(body)) } as Member);
    } else if (sub === 'documents') {
      const file = body as Blob;
      if (!file.size) throw new ApiError('The file is empty', 400);
      if (file.size > 1024 * 1024) throw new ApiError('The preview accepts files up to 1 MB', 413);
      const buf = new Uint8Array(await file.arrayBuffer());
      let bin = ''; for (const b of buf) bin += String.fromCharCode(b);
      i.documents.unshift({ id: uid(), filename: url.searchParams.get('filename') ?? 'file', mime: 'application/octet-stream', size: file.size, sha256: await hex(buf), createdAt: now(), data: btoa(bin) });
    } else if (sub === 'publish') {
      if (method === 'DELETE') { i.publishedSlug = null; i.consentAt = null; }
      else if (body?.consent !== true) throw new ApiError('Consent is required to publish', 400);
      else { i.publishedSlug = `${slugify(i.title)}-${uid().slice(0, 6)}`; i.consentAt = now(); }
    } else if (method === 'DELETE') {
      state.ideas = state.ideas.filter((x) => x !== i);
      return { ok: true };
    }
    i.updatedAt = now();
    return view(i);
  }
  throw new ApiError('Not found', 404);
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  await new Promise((r) => setTimeout(r, 30));
  const result = await route(method, new URL(path, 'http://preview'), body);
  if (method !== 'GET') persist();
  return structuredClone(result) as T;
}
export async function download(_id: string, _filename: string): Promise<void> {}
