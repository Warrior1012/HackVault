import type { Category, EngineMode, Idea, Match, Project } from './types';
import { buildIdf, cosineMap, cosineVec, tokens, weights, words, stem, type Idf } from './text';

export const WEIGHTS = { semantic: 0.45, keyword: 0.15, problem: 0.15, features: 0.15, audience: 0.05, tech: 0.05 } as const;
export const THRESHOLDS = { close: 55, partial: 30 } as const;
// Raw cosine is rescaled to 0..1 per engine. These are hand-set, not statistically validated.
export const CALIBRATION = { gemini: { floor: 0.55, ceil: 0.95 }, local: { floor: 0, ceil: 0.6 } } as const;
const FEATURE_MATCH = 0.3;

export const categorize = (score: number): Category =>
  score >= THRESHOLDS.close ? 'Close Match' : score >= THRESHOLDS.partial ? 'Partial Match' : 'Distant Match';

export const ideaText = (i: Idea) => [i.title, i.problem, i.audience, i.solution, i.features.join('. '), i.domain].join('\n');
export const projectText = (p: Project) => [p.title, p.problem, p.audience, p.description, p.features.join('. '), p.domain].join('\n');
export const corpusIdf = (projects: Project[]) => buildIdf(projects.map((p) => `${projectText(p)} ${p.tech.join(' ')}`));

const TECH_ALIAS: Record<string, string> = {
  reactjs: 'react', 'react.js': 'react', node: 'nodejs', 'node.js': 'nodejs', postgres: 'postgresql', 'gemini api': 'gemini',
  ts: 'typescript', js: 'javascript', 'next.js': 'nextjs', tensorflow: 'tensorflow', 'tensorflow lite': 'tensorflow',
};
export const normTech = (t: string) => { const k = t.trim().toLowerCase(); return TECH_ALIAS[k] ?? k.replace(/[\s.\-]/g, ''); };
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const pct = (x: number) => Math.round(clamp(x) * 100);
/** Field cosine of 0.5 or more is treated as full overlap. */
const overlap = (a: string, b: string, idf: Idf) => clamp(cosineMap(weights(a, idf), weights(b, idf)) / 0.5);

export function scoreMatch(idea: Idea, ideaVec: number[], project: Project, vec: number[], mode: EngineMode, idf: Idf): Match {
  const cosine = cosineVec(ideaVec, vec);
  const { floor, ceil } = CALIBRATION[mode];
  const semantic = clamp((cosine - floor) / (ceil - floor));

  // Keyword: how much of the idea's (rarity-weighted) vocabulary also appears in the project.
  const mine = weights(ideaText(idea), idf);
  const theirs = new Set(tokens(`${projectText(project)} ${project.tech.join(' ')}`));
  let total = 0, hit = 0;
  for (const [t, w] of mine) { total += w; if (theirs.has(t)) hit += w; }
  const keyword = clamp(total ? hit / total / 0.6 : 0);

  const surface = new Map(words(ideaText(idea)).map((w) => [stem(w), w]));
  const sharedTerms = [...mine].filter(([t]) => theirs.has(t)).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => surface.get(t) ?? t);

  const matchedFeatures: Match['matchedFeatures'] = [];
  const used = new Set<string>();
  const onlyMine: string[] = [];
  for (const f of idea.features) {
    let best = { theirs: '', score: 0 };
    for (const g of project.features) {
      if (used.has(g)) continue;
      const s = cosineMap(weights(f, idf), weights(g, idf));
      if (s > best.score) best = { theirs: g, score: s };
    }
    if (best.score >= FEATURE_MATCH) { matchedFeatures.push({ mine: f, theirs: best.theirs, score: pct(best.score) }); used.add(best.theirs); }
    else onlyMine.push(f);
  }
  const onlyTheirs = project.features.filter((g) => !used.has(g));
  const features = idea.features.length ? matchedFeatures.length / idea.features.length : 0;

  const theirTech = new Set(project.tech.map(normTech));
  const myTech = new Set(idea.tech.map(normTech));
  const sharedTech = idea.tech.filter((t) => theirTech.has(normTech(t)));
  const onlyMineTech = idea.tech.filter((t) => !theirTech.has(normTech(t)));
  const onlyTheirsTech = project.tech.filter((t) => !myTech.has(normTech(t)));
  const union = new Set([...myTech, ...theirTech]).size;
  const tech = union ? sharedTech.length / union : 0;

  const raw = {
    semantic, keyword, features, tech,
    problem: overlap(idea.problem, `${project.problem} ${project.description}`, idf),
    audience: overlap(idea.audience, project.audience, idf),
  };
  const overall = pct((Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).reduce((n, k) => n + WEIGHTS[k] * raw[k], 0));
  const scores = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, pct(v)])) as Match['scores'];

  const evidence: string[] = [];
  if (sharedTerms.length) evidence.push(`Both descriptions use: ${sharedTerms.slice(0, 6).join(', ')}.`);
  if (matchedFeatures.length) evidence.push(`${matchedFeatures.length} of your ${idea.features.length} features resemble features in this record, e.g. “${matchedFeatures[0].mine}” and “${matchedFeatures[0].theirs}”.`);
  else evidence.push('None of your listed features closely matches a feature in this record.');
  if (sharedTech.length) evidence.push(`Shared technology: ${sharedTech.join(', ')}. Common tools alone say little about originality.`);
  if (idea.domain !== project.domain) evidence.push(`The domains differ (${idea.domain} and ${project.domain}).`);

  return { project, overall, category: categorize(overall), scores, cosine: Math.round(cosine * 1000) / 1000,
    sharedTerms, matchedFeatures, onlyMine, onlyTheirs, sharedTech, onlyMineTech, onlyTheirsTech, evidence };
}

export function rankMatches(idea: Idea, ideaVec: number[], candidates: { project: Project; vec: number[] }[], mode: EngineMode, idf: Idf, limit = 5): Match[] {
  return candidates.map((c) => scoreMatch(idea, ideaVec, c.project, c.vec, mode, idf))
    .sort((a, b) => b.overall - a.overall || b.cosine - a.cosine).slice(0, limit);
}

export const asIdea = (p: Project): Idea => ({
  title: p.title, problem: p.problem, audience: p.audience, solution: p.description, features: p.features, tech: p.tech, domain: p.domain,
});
