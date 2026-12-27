// Deterministic text processing used for keyword matching and the no-key fallback.
export const DIMS = 768;
const STOP = new Set(('a an and are as at be been being but by can could do does for from had has have how if in into is it its ' +
  'may might more most no not of on or our should so than that the their them then there these they this those to up use used ' +
  'using via was we were what when where which while who why will with would you your each every other some such only also very ' +
  'app application platform system project solution tool user users help helps need needs based provide provides').split(' '));
const SYNONYMS: Record<string, string> = {
  grower: 'farmer', physician: 'doctor', clinician: 'doctor', pupil: 'student', learner: 'student', trash: 'waste',
  garbage: 'waste', rubbish: 'waste', illness: 'disease', sickness: 'disease', photo: 'image', picture: 'image',
  photograph: 'image', crop: 'crop', medicine: 'medication', drug: 'medication', vehicle: 'vehicle', car: 'vehicle',
  alert: 'notify', notification: 'notify', reminder: 'remind', forecast: 'predict', prediction: 'predict',
  detection: 'detect', identify: 'detect', diagnose: 'detect', diagnosis: 'detect', power: 'energy', electricity: 'energy',
};
export function stem(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';
  else if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (SYNONYMS[w]) return SYNONYMS[w];
  if (w.length > 6 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 5 && w.endsWith('ed')) w = w.slice(0, -2);
  if (w.length > 3 && /([b-df-hj-np-tv-z])\1$/.test(w) && !/(ll|ss)$/.test(w)) w = w.slice(0, -1);
  return SYNONYMS[w] ?? w;
}
export const words = (s: string): string[] =>
  s.toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').split(' ').filter((w) => w.length > 1 && !STOP.has(w));
export const tokens = (s: string): string[] => words(s).map(stem).filter((w) => !STOP.has(w));

export type Idf = (term: string) => number;
export function buildIdf(docs: string[]): Idf {
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(tokens(d))) df.set(t, (df.get(t) ?? 0) + 1);
  return (t) => Math.log(1 + (docs.length + 1) / ((df.get(t) ?? 0) + 1));
}
export function weights(s: string, idf: Idf): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens(s)) tf.set(t, (tf.get(t) ?? 0) + 1);
  for (const [t, n] of tf) tf.set(t, (1 + Math.log(n)) * idf(t));
  return tf;
}
export function cosineMap(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0, na = 0, nb = 0;
  for (const [t, v] of a) { na += v * v; dot += v * (b.get(t) ?? 0); }
  for (const v of b.values()) nb += v * v;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Hashed bag of words and word pairs. Measures shared vocabulary, NOT meaning. */
export function localEmbed(s: string): number[] {
  const t = tokens(s);
  const counts = new Map<string, number>();
  const add = (k: string, w: number) => counts.set(k, (counts.get(k) ?? 0) + w);
  t.forEach((x, i) => { add(x, 1); if (i) add(`${t[i - 1]}_${x}`, 0.5); });
  const v = new Array<number>(DIMS).fill(0);
  for (const [k, n] of counts) v[hash(k) % DIMS] += Math.sqrt(n);
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm);
}
export function cosineVec(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
