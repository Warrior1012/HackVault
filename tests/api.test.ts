import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { start } from './helpers';
import { SEED } from '../shared/seed';
import { EXAMPLE } from '../web/src/pages/example';
import { asIdea } from '../shared/match';

process.env.SESSION_SECRET = 'test-secret-that-is-long-enough-1234567890';
process.env.GEMINI_API_KEY = ''; process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? ''; process.env.FIREBASE_PROJECT_ID = '';
let t: Awaited<ReturnType<typeof start>>, a: string, b: string, checkId: string, ideaId: string, docId: string;
before(async () => {
  t = await start();
  a = (await t.call('POST', '/auth/register', undefined, { email: 'a@test.dev', password: 'password123', name: 'Asha' })).body.token;
  b = (await t.call('POST', '/auth/demo', undefined, {})).body.token;
});
after(() => t.stop());

test('seed: 48 demo records, six domains, all labelled', async () => {
  const { body } = await t.call('GET', '/projects');
  assert.equal(body.length, 48);
  assert.equal(new Set(body.map((p: any) => p.domain)).size, 6);
  assert.ok(body.every((p: any) => p.isDemo && p.event.startsWith('DEMO') && p.team.startsWith('DEMO') && p.achievement.startsWith('DEMO')));
});
test('archive search and every filter', async () => {
  const get = async (qs: string) => (await t.call('GET', `/projects?${qs}`)).body;
  assert.ok((await get('q=pothole')).some((p: any) => p.title === 'PotholePatrol'));
  assert.equal((await get('domain=Healthcare')).length, 8);
  assert.equal((await get(`event=${encodeURIComponent('DEMO CityStack')}`)).length, 8);
  assert.ok((await get('year=2024')).every((p: any) => p.year === 2024));
  assert.equal((await get(`achievement=${encodeURIComponent('DEMO Winner')}`)).length, 12);
  assert.equal((await get("q=%27%3B%20drop%20table%20projects%3B--")).length, 0);
});
test('auth: bad password, duplicate, missing and forged tokens', async () => {
  assert.equal((await t.call('POST', '/auth/login', undefined, { email: 'a@test.dev', password: 'wrongpassword' })).status, 401);
  assert.equal((await t.call('POST', '/auth/login', undefined, { email: 'A@test.dev', password: 'password123' })).status, 200);
  assert.equal((await t.call('POST', '/auth/register', undefined, { email: 'A@test.dev', password: 'password123' })).status, 409);
  assert.equal((await t.call('GET', '/ideas')).status, 401);
  assert.equal((await t.call('GET', '/ideas', 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.')).status, 401);
});
test('checker: validation, five ranked matches, sensible categories', async () => {
  const bad = await t.call('POST', '/checks', a, { ...EXAMPLE, problem: 'short', features: [] });
  assert.equal(bad.status, 400); assert.ok(bad.body.fields.problem && bad.body.fields.features);
  const { body, status } = await t.call('POST', '/checks', a, EXAMPLE);
  assert.equal(status, 201); checkId = body.id;
  assert.equal(body.matches.length, 5);
  assert.equal(body.matches[0].project.title, 'LeafDoctor');
  const scores = body.matches.map((m: any) => m.overall);
  assert.deepEqual(scores, [...scores].sort((x, y) => y - x));
  console.log('  example idea →', body.matches.map((m: any) => `${m.project.title} ${m.overall} ${m.category}`).join(' | '));
  const again = await t.call('POST', '/checks', a, EXAMPLE);
  assert.deepEqual(again.body.matches.map((m: any) => m.overall), scores, 'deterministic');
});
test('checker: an exact copy is Close, an unrelated idea is Distant', async () => {
  const copy = (await t.call('POST', '/checks', a, asIdea(SEED[0]))).body.matches[0];
  assert.equal(copy.project.title, SEED[0].title); assert.equal(copy.category, 'Close Match'); assert.ok(copy.overall >= 90);
  const far = (await t.call('POST', '/checks', a, { title: 'ChessTutor', domain: 'AI', audience: 'amateur chess players',
    problem: 'Chess enthusiasts cannot analyse their endgame blunders after tournaments.', solution: 'An engine that replays games and narrates tactical mistakes move by move.',
    features: ['PGN import', 'Blunder timeline'], tech: ['Rust', 'WebAssembly'] })).body.matches[0];
  assert.equal(far.category, 'Distant Match');
});
test('gap coach: five grounded differentiators', async () => {
  const { body } = await t.call('POST', `/checks/${checkId}/coach`, a, {});
  assert.equal(body.source, 'rules'); assert.equal(body.differentiation.length, 5);
  const titles = (await t.call('GET', `/checks/${checkId}`, a)).body.matches.map((m: any) => m.project.title);
  for (const list of Object.values(body).filter(Array.isArray) as any[]) for (const s of list) for (const x of s.basedOn) assert.ok(titles.includes(x));
});
test('vault: versions, team, file hashes', async () => {
  const made = await t.call('POST', '/ideas', a, { idea: EXAMPLE }); assert.equal(made.status, 201); ideaId = made.body.id;
  const v2 = await t.call('POST', `/ideas/${ideaId}/versions`, a, { idea: { ...EXAMPLE, title: 'CropGuard 2' }, note: 'renamed' });
  assert.deepEqual(v2.body.versions.map((v: any) => v.version), [2, 1]);
  assert.equal(v2.body.versions[1].content.title, 'CropGuard');
  assert.equal((await t.call('POST', `/ideas/${ideaId}/members`, a, { name: 'Ravi', email: '', role: 'design' })).body.members.length, 1);
  const file = Buffer.from('{"plan":"secret"}');
  const up = await t.call('POST', `/ideas/${ideaId}/documents?filename=plan.json`, a, file);
  assert.equal(up.body.documents[0].sha256, createHash('sha256').update(file).digest('hex')); docId = up.body.documents[0].id;
  assert.equal((await t.call('POST', `/documents/${docId}/verify`, a)).body.match, true);
  assert.equal((await t.call('POST', `/documents/${docId}/verify`, a, file)).body.match, true);
  assert.equal((await t.call('POST', `/documents/${docId}/verify`, a, Buffer.from('changed'))).body.match, false);
  assert.deepEqual((await t.call('GET', `/documents/${docId}/download`, a)).body, { plan: 'secret' });
  for (let i = 1; i < 20; i++) assert.equal((await t.call('POST', `/ideas/${ideaId}/documents?filename=extra-${i}.txt`, a, Buffer.from('x'))).status, 201);
  assert.equal((await t.call('POST', `/ideas/${ideaId}/documents?filename=over-quota.txt`, a, Buffer.from('x'))).status, 413);
  assert.equal((await t.call('POST', `/ideas/${ideaId}/documents?filename=big.bin`, a, Buffer.alloc(6 * 1024 * 1024))).status, 413);
});
test('another user cannot read or change anything private', async () => {
  for (const [m, p, body] of [['GET', `/ideas/${ideaId}`], ['GET', `/checks/${checkId}`], ['POST', `/checks/${checkId}/coach`, {}],
    ['POST', `/ideas/${ideaId}/versions`, { idea: EXAMPLE }], ['POST', `/ideas/${ideaId}/members`, { name: 'Eve', email: '', role: '' }],
    ['GET', `/documents/${docId}/download`], ['DELETE', `/documents/${docId}`], ['DELETE', `/ideas/${ideaId}`],
    ['POST', `/ideas/${ideaId}/publish`, { consent: true }]] as const) {
    assert.equal((await t.call(m, p, b, body)).status, 404, `${m} ${p}`);
  }
  assert.deepEqual((await t.call('GET', '/ideas', b)).body, []);
  assert.equal((await t.call('GET', '/stats', b)).body.checks, 0);
});
test('row-level security holds even without WHERE clauses', async () => {
  const other = await t.db.asUser('someone-else', async (q) => ({
    ideas: await q('SELECT * FROM saved_ideas'), versions: await q('SELECT * FROM idea_versions'), docs: await q('SELECT * FROM uploaded_documents'), checks: await q('SELECT * FROM idea_checks') }));
  assert.deepEqual(Object.values(other).map((x) => x.length), [0, 0, 0, 0]);
  await assert.rejects(t.db.asUser('someone-else', (q) => q(`INSERT INTO idea_versions (id, idea_id, user_id, version, content, note, content_hash) VALUES ('x',$1,'someone-else',9,'{}','','')`, [ideaId])));
  await assert.rejects(t.db.asUser('someone-else', (q) => q('SELECT * FROM users')));
  await assert.rejects(t.db.asUser('someone-else', (q) => q(`UPDATE idea_versions SET note='x'`)));
});
test('private ideas stay out of the index until consent', async () => {
  const count = async () => (await t.call('GET', '/projects')).body.length;
  assert.equal(await count(), 48);
  assert.equal((await t.call('POST', `/ideas/${ideaId}/publish`, a, {})).status, 400);
  assert.equal(await count(), 48);
  const pub = await t.call('POST', `/ideas/${ideaId}/publish`, a, { consent: true });
  assert.ok(pub.body.publishedSlug); assert.equal(await count(), 49);
  const found = await t.call('POST', '/checks', b, EXAMPLE);
  assert.equal(found.body.matches[0].project.achievement, 'Unverified submission');
  await t.call('DELETE', `/ideas/${ideaId}/publish`, a);
  assert.equal(await count(), 48);
});
test('judge related matches, dashboard stats, delete', async () => {
  const rel = (await t.call('GET', '/projects/demo-leafdoctor/related', a)).body;
  assert.equal(rel.matches.length, 5); assert.ok(!rel.matches.some((m: any) => m.project.slug === 'demo-leafdoctor'));
  const s = (await t.call('GET', '/stats', a)).body;
  assert.equal(s.projects, 48); assert.equal(s.savedIdeas, 1); assert.ok(s.checks >= 3 && s.recentChecks.length >= 3);
  assert.equal((await t.call('DELETE', `/ideas/${ideaId}`, a)).status, 200);
  assert.equal((await t.db.q('SELECT count(*)::int n FROM uploaded_documents'))[0].n, 0);
});
