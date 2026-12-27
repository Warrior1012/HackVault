import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { openDb } from '../server/db';
import { parseWinnerCsv } from '../shared/csv-import';
import { slugify } from '../shared/seed';

const args = process.argv.slice(2);
const input = args.find((arg) => !arg.startsWith('--'));
const apply = args.includes('--apply');
if (!input) {
  console.error('Usage: npm run import:csv -- path/to/data.csv [--apply]');
  process.exit(1);
}

const parsed = parseWinnerCsv(readFileSync(input, 'utf8'));
const prepared = parsed.projects.map((p) => {
  const identity = [p.event, p.year, p.college, p.team, p.title, p.sourceUrl].join('|');
  const hash = createHash('sha256').update(identity.toLowerCase()).digest('hex');
  const slug = slugify(p.title).slice(0, 72) + '-' + hash.slice(0, 12);
  return { ...p, id: 'real-' + hash.slice(0, 24), slug };
});

const db = await openDb();
try {
  const existingRows = await db.q<{ slug: string }>('SELECT slug FROM projects');
  const existing = new Set(existingRows.map((r) => r.slug));
  const inserted = prepared.filter((p) => !existing.has(p.slug)).length;
  const updated = prepared.length - inserted;
  const byState = new Map<string, number>();
  const byDomain = new Map<string, number>();
  for (const p of prepared) {
    const state = p.state || 'Unknown';
    byState.set(state, (byState.get(state) ?? 0) + 1);
    byDomain.set(p.domain, (byDomain.get(p.domain) ?? 0) + 1);
  }

  console.log('HackVault real-project CSV import');
  console.log('Input rows: ' + parsed.inputRows);
  console.log('Eligible records: ' + prepared.length);
  console.log('New records: ' + inserted);
  console.log('Existing records to update: ' + updated);
  console.log('Duplicate rows skipped: ' + parsed.duplicates);
  console.log('Rejected rows: ' + parsed.rejected.length);
  console.log('Records by state:');
  for (const [key, value] of [...byState].sort((a, b) => a[0].localeCompare(b[0]))) console.log('  ' + key + ': ' + value);
  console.log('Records by inferred domain:');
  for (const [key, value] of [...byDomain].sort((a, b) => a[0].localeCompare(b[0]))) console.log('  ' + key + ': ' + value);
  if (parsed.rejected.length) {
    console.log('Rejected rows (review source and fill missing facts before importing):');
    for (const r of parsed.rejected) console.log('  CSV row ' + r.rowNumber + ' [' + (r.state || 'unknown state') + '] ' + (r.title || '(no title)') + ': ' + r.reason);
  }

  if (!apply) {
    console.log('DRY RUN ONLY. No CSV records were written. Re-run with --apply to upsert these records.');
    console.log('The database initializer may ensure its existing fictional DEMO seed records are present.');
  } else {
    const insertSql =
      "INSERT INTO projects (id, slug, title, description, problem, audience, features, tech, domain, event_id, year, " +
      "achievement, team_name, github_url, source_url, college, city, state, source_type, is_demo, published_by, search) " +
      "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,false,NULL,to_tsvector('english',$20)) " +
      "ON CONFLICT (slug) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description, problem=EXCLUDED.problem, " +
      "audience=EXCLUDED.audience, features=EXCLUDED.features, tech=EXCLUDED.tech, domain=EXCLUDED.domain, event_id=EXCLUDED.event_id, " +
      "year=EXCLUDED.year, achievement=EXCLUDED.achievement, team_name=EXCLUDED.team_name, github_url=EXCLUDED.github_url, " +
      "source_url=EXCLUDED.source_url, college=EXCLUDED.college, city=EXCLUDED.city, state=EXCLUDED.state, " +
      "source_type=EXCLUDED.source_type, is_demo=false, published_by=NULL, search=EXCLUDED.search";

    await db.tx(async (q) => {
      for (const p of prepared) {
        const [event] = await q<{ id: number }>(
          'INSERT INTO hackathon_events (name, is_demo) VALUES ($1,false) ON CONFLICT (name) DO UPDATE SET is_demo=false RETURNING id',
          [p.event],
        );
        const search = [p.title, p.problem, p.description, p.college, p.city, p.state, p.event, p.tech.join(' '), p.domain]
          .filter(Boolean).join(' ');
        await q(insertSql, [
          p.id, p.slug, p.title, p.description, p.problem, p.audience, p.features, p.tech, p.domain, event.id, p.year,
          p.achievement, p.team, p.githubUrl, p.sourceUrl, p.college ?? null, p.city ?? null, p.state ?? null,
          p.sourceType ?? 'other', search,
        ]);
      }
    });
    console.log('IMPORT COMPLETE: inserted ' + inserted + ', refreshed ' + updated + ' records.');
  }
} finally {
  await db.close();
}
