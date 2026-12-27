import type { Domain, Project } from './types';

export interface CsvReject {
  rowNumber: number;
  reason: string;
  state: string;
  event: string;
  title: string;
}
export interface WinnerCsvResult {
  inputRows: number;
  projects: Project[];
  rejected: CsvReject[];
  duplicates: number;
}

const REQUIRED = [
  'Hackathon', 'College', 'City', 'State', 'Year', 'Team name', 'Project title',
  'Problem', 'Solution summary', 'Tech', 'Position', 'Source URL', 'GitHub URL', 'Source type',
];

function parseRows(source: string): string[][] {
  const input = source.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field.length === 0) {
      quoted = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
    } else if (c !== '\r') {
      field += c;
    }
  }
  if (quoted) throw new Error('CSV ends inside a quoted field.');
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim().length > 0));
}

function clean(value: string | undefined): string {
  const v = (value ?? '').trim();
  return !v || /^not found$/i.test(v) ? '' : v;
}

function safeUrl(value: string): string | null {
  const v = clean(value);
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch { return null; }
}

function techList(value: string): string[] {
  return clean(value)
    .replace(/\s*\/\s*not found\b/ig, '')
    .split(/[;,]/)
    .map((v) => v.trim())
    .filter((v) => v && !/^not found$/i.test(v));
}

export function inferDomain(value: string): Domain {
  const s = value.toLowerCase();
  const has = (re: RegExp) => re.test(s);

  if (has(/\b(health|healthcare|medical|medicine|patient|hospital|diagnos|disease|clinical|doctor|vaccine|wellness|malnutrition|pathogen|pharma)\b/)) return 'Healthcare';
  if (has(/\b(agri|agriculture|farmer|farming|crop|coconut|mandi|livestock|dairy|irrigation|soil|jute)\b/)) return 'Agriculture';
  if (has(/\b(education|student|school|college|classroom|learning|learn|study|syllabus|teacher|academic|curriculum|career guidance)\b/)) return 'Education';
  if (has(/\b(sustainab|environment|climate|carbon|waste|recycl|solar|renewable|energy|pollution|river|water quality|biomass|greenhouse)\b/)) return 'Sustainability';
  if (has(/\b(traffic|parking|commut|transport|transit|bus route|pothole|road network|smart city|civic|municipal|urban mobility|flood warning)\b/)) return 'Smart Cities';
  if (has(/\b(ai|artificial intelligence|machine learning|deep learning|rag|agentic|chatbot|computer vision|nlp|generative|automation|predictive model)\b/)) return 'AI';
  return 'Other';
}

export function parseWinnerCsv(source: string): WinnerCsvResult {
  const records = parseRows(source);
  if (!records.length) throw new Error('CSV is empty.');
  const headers = records[0].map((h) => h.trim());
  const missingHeaders = REQUIRED.filter((h) => !headers.includes(h));
  if (missingHeaders.length) throw new Error('Missing CSV columns: ' + missingHeaders.join(', '));

  const projects: Project[] = [];
  const rejected: CsvReject[] = [];
  const seen = new Set<string>();
  let duplicates = 0;

  for (let i = 1; i < records.length; i++) {
    const values = records[i];
    const row = Object.fromEntries(headers.map((h, j) => [h, (values[j] ?? '').trim()])) as Record<string, string>;
    const event = clean(row.Hackathon);
    const state = clean(row.State);
    const title = clean(row['Project title']);
    const yearText = clean(row.Year);
    const year = Number(yearText);
    const sourceUrl = safeUrl(row['Source URL']);
    const reasons: string[] = [];

    if (!event) reasons.push('Hackathon name missing');
    if (!title) reasons.push('Project title missing in source');
    if (!/^\d{4}$/.test(yearText) || year < 2000 || year > 2100) reasons.push('Year missing or invalid');
    if (!state) reasons.push('State missing');
    if (!clean(row.College)) reasons.push('College missing');
    if (!sourceUrl) reasons.push('Valid source URL missing');

    if (reasons.length) {
      rejected.push({ rowNumber: i + 1, reason: reasons.join('; '), state, event, title });
      continue;
    }

    const key = [event, yearText, clean(row.College), clean(row['Team name']), title, sourceUrl]
      .map((v) => (v ?? '').toLowerCase().replace(/\s+/g, ' ').trim()).join('|');
    if (seen.has(key)) { duplicates++; continue; }
    seen.add(key);

    const description = clean(row['Solution summary']);
    const problem = clean(row.Problem);
    const tech = techList(row.Tech);
    const sourceTypeRaw = clean(row['Source type']).toLowerCase();
    const sourceType = sourceTypeRaw === 'github claim' ? 'github_claim'
      : sourceTypeRaw === 'news' ? 'news' : sourceTypeRaw === 'official' ? 'official' : 'other';

    projects.push({
      id: '', slug: '', title,
      description,
      problem,
      audience: '',
      features: [],
      tech,
      domain: inferDomain([title, problem, description, tech.join(' '), event].join(' ')),
      event,
      year,
      achievement: clean(row.Position),
      team: clean(row['Team name']),
      githubUrl: safeUrl(row['GitHub URL']),
      sourceUrl,
      isDemo: false,
      college: clean(row.College),
      city: clean(row.City) || null,
      state,
      sourceType,
    });
  }

  return { inputRows: records.length - 1, projects, rejected, duplicates };
}
