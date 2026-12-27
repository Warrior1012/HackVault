export const DOMAINS = ['Healthcare', 'Agriculture', 'Education', 'Sustainability', 'AI', 'Smart Cities', 'Other'] as const;
export type Domain = (typeof DOMAINS)[number];

export interface Idea {
  title: string; problem: string; audience: string; solution: string;
  features: string[]; tech: string[]; domain: Domain;
}
export interface Project {
  id: string; slug: string; title: string; description: string; problem: string; audience: string;
  features: string[]; tech: string[]; domain: Domain; event: string; year: number; achievement: string;
  team: string; githubUrl: string | null; sourceUrl: string | null; isDemo: boolean;
  college?: string | null; city?: string | null; state?: string | null; sourceType?: string | null;
}
export type Category = 'Close Match' | 'Partial Match' | 'Distant Match';
export interface Match {
  project: Project; overall: number; category: Category;
  scores: { semantic: number; keyword: number; problem: number; features: number; audience: number; tech: number };
  cosine: number;
  sharedTerms: string[];
  matchedFeatures: { mine: string; theirs: string; score: number }[];
  onlyMine: string[]; onlyTheirs: string[];
  sharedTech: string[]; onlyMineTech: string[]; onlyTheirsTech: string[];
  evidence: string[];
}
export type EngineMode = 'gemini' | 'local';
export interface Report {
  id: string; idea: Idea; matches: Match[]; mode: EngineMode; model: string;
  createdAt: string; notice?: string; coach?: Coach | null;
}
export interface Suggestion { title: string; why: string; how: string; basedOn: string[] }
export interface Coach {
  source: 'gemini' | 'rules'; notice?: string;
  differentiation: Suggestion[]; missingFeatures: Suggestion[]; underservedAudiences: Suggestion[];
  useCases: Suggestion[]; technical: Suggestion[]; implementation: Suggestion[];
}
export interface Version { id: string; version: number; content: Idea; note: string; contentHash: string; createdAt: string }
export interface Member { id: string; name: string; email: string; role: string }
export interface Doc { id: string; filename: string; mime: string; size: number; sha256: string; createdAt: string }
export interface IdeaSummary { id: string; title: string; domain: Domain; versions: number; documents: number; updatedAt: string; published: boolean }
export interface IdeaDetail {
  id: string; title: string; createdAt: string; updatedAt: string;
  publishedSlug: string | null; consentAt: string | null;
  versions: Version[]; members: Member[]; documents: Doc[];
}
export interface Stats {
  projects: number; events: number; checks: number; savedIdeas: number;
  byDomain: { domain: string; count: number }[];
  recentChecks: { id: string; title: string; top: number; category: Category; createdAt: string }[];
  recentProjects: Project[];
}
export interface AppConfig {
  auth: 'firebase' | 'demo'; ai: EngineMode; model: string; database: 'postgres' | 'pglite' | 'browser';
  firebase?: { apiKey: string; authDomain: string; projectId: string; appId?: string };
}
