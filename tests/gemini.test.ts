// Exercises the Gemini code path against a local stand-in. It does not test Google's service.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { localEmbed } from '../shared/text';
import { EXAMPLE } from '../web/src/pages/example';

test('gemini mode: embeds, coaches, filters invented titles, falls back on failure', async () => {
  let fail = false;
  const seen: string[] = [];
  const fake = createServer((req, res) => {
    let raw = ''; req.on('data', (d) => (raw += d)); req.on('end', () => {
      seen.push(req.url!);
      if (fail) { res.writeHead(500, { 'content-type': 'application/json' }); return void res.end('{"error":{"message":"down"}}'); }
      const body = JSON.parse(raw);
      res.writeHead(200, { 'content-type': 'application/json' });
      if (/mbedContent/i.test(req.url!)) {
        const list = body.requests ?? [body];
        const embeddings = list.map((r: any) => ({ values: localEmbed(r.content.parts[0].text) }));
        return void res.end(JSON.stringify(req.url!.includes('batch') ? { embeddings } : { embedding: embeddings[0], embeddings }));
      }
      const s = { title: 'T', why: 'W', how: 'H', basedOn: ['LeafDoctor', 'Invented Winner 3000'] };
      const out = { differentiation: [s, s, s, s, s], missingFeatures: [s], underservedAudiences: [s], useCases: [s], technical: [s], implementation: [s] };
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }));
    });
  }).listen(0);
  await once(fake, 'listening');
  Object.assign(process.env, { GEMINI_API_KEY: 'test-key', GEMINI_BASE_URL: `http://localhost:${(fake.address() as any).port}`,
    SESSION_SECRET: 'test-secret-that-is-long-enough-1234567890', DATABASE_URL: '', FIREBASE_PROJECT_ID: '' });
  const { start } = await import('./helpers');
  const t = await start();
  try {
    const token = (await t.call('POST', '/auth/demo', undefined, {})).body.token;
    const report = (await t.call('POST', '/checks', token, EXAMPLE)).body;
    assert.equal(report.mode, 'gemini'); assert.equal(report.matches.length, 5); assert.ok(seen.some((u) => /gemini-embedding-2/.test(u)));
    const coach = (await t.call('POST', `/checks/${report.id}/coach`, token, {})).body;
    assert.equal(coach.source, 'gemini'); assert.deepEqual(coach.differentiation[0].basedOn, ['LeafDoctor']);
    fail = true;
    const down = (await t.call('POST', '/checks', token, EXAMPLE)).body;
    assert.equal(down.mode, 'local'); assert.match(down.notice, /unavailable/);
    assert.equal((await t.call('POST', `/checks/${report.id}/coach`, token, {})).body.source, 'rules');
  } finally { await t.stop(); fake.close(); }
});
