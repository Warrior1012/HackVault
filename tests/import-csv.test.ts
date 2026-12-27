import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseWinnerCsv } from '../shared/csv-import';

const HEADER = 'Hackathon,College,City,State,Year,Team name,Project title,Problem,Solution summary,Tech,Position,Source URL,GitHub URL,Source type';

test('CSV parser handles quoted commas, escaped quotes and embedded newlines', () => {
  const csv = HEADER + '\n' +
    '"Demo Hackathon","Example, College",City,State,2025,Team,Project,"A ""quoted"" problem","Two lines\nof solution","AI, React",Winner,https://example.com/source,Not found,official\n';
  const result = parseWinnerCsv(csv);
  assert.equal(result.inputRows, 1);
  assert.equal(result.projects.length, 1);
  assert.equal(result.projects[0].college, 'Example, College');
  assert.equal(result.projects[0].problem, 'A "quoted" problem');
  assert.equal(result.projects[0].description, 'Two lines\nof solution');
  assert.deepEqual(result.projects[0].tech, ['AI', 'React']);
  assert.equal(result.projects[0].githubUrl, null);
});

test('checked-in statewise dataset imports only complete, traceable project identities', () => {
  const csv = readFileSync(new URL('../hackvault_india_statewise_2024_2026_india_winners.csv', import.meta.url), 'utf8');
  const result = parseWinnerCsv(csv);
  assert.equal(result.inputRows, 76);
  assert.equal(result.projects.length, 63);
  assert.equal(result.rejected.length, 13);
  assert.equal(result.rejected.filter((r) => r.reason.includes('Project title missing')).length, 12);
  assert.equal(result.rejected.filter((r) => r.reason.includes('Year missing or invalid')).length, 1);
  assert.equal(result.duplicates, 0);
  assert.equal(new Set(result.projects.map((p) => p.state)).size, 22);
  assert.ok(result.projects.every((p) => p.sourceUrl && p.title && p.year > 2000));
  assert.ok(result.projects.every((p) => !p.isDemo));
});
