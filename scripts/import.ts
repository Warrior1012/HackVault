// Add real, verified projects to the public index: npm run import -- projects.json
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { insertProject, openDb } from '../server/db';
import { DOMAINS } from '../shared/types';

const record = z.object({
  title: z.string().min(3), description: z.string(), problem: z.string(), audience: z.string(),
  features: z.array(z.string()), tech: z.array(z.string()), domain: z.enum(DOMAINS), event: z.string(), year: z.number().int(),
  achievement: z.string(), team: z.string(), githubUrl: z.url({ protocol: /^https?$/ }).nullable(), sourceUrl: z.url({ protocol: /^https?$/ }),
});
const file = process.argv[2];
if (!file) throw new Error('Usage: npm run import -- projects.json');
const rows = z.array(record).parse(JSON.parse(readFileSync(file, 'utf8')));
const db = await openDb();
await db.tx(async (q) => { for (const p of rows) await insertProject(q, { ...p, id: '', slug: '', isDemo: false }); });
console.log(`Imported ${rows.length} project(s). Embeddings are created on the next analysis.`);
await db.close();
