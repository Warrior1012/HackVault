import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

test('Bixu fails over from primary Gemini to Gemini 3.5 Flash, then Groq, then rules', async () => {
  let geminiDown = false;
  let groqDown = false;
  const geminiModels: string[] = [];
  const bixuReply = {
    answer: 'Start with one user pain, then prove the workflow with a small measurable pilot.',
    takeaways: ['Name the target user', 'Show one end-to-end demo'],
    sources: [],
    followUps: ['Turn this into an MVP plan'],
  };

  const geminiServer = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const match = req.url?.match(/\/models\/([^:]+):generateContent/);
      const model = match?.[1] ?? 'unknown';
      geminiModels.push(model);
      if (model === 'primary-model' || geminiDown) {
        res.writeHead(503, { 'content-type': 'application/json' });
        return void res.end(JSON.stringify({ error: { message: 'temporarily unavailable', status: 'UNAVAILABLE' } }));
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(bixuReply) }] } }] }));
    });
  }).listen(0, '127.0.0.1');
  await once(geminiServer, 'listening');

  const groqServer = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      if (groqDown) {
        res.writeHead(503, { 'content-type': 'application/json' });
        return void res.end(JSON.stringify({ error: { message: 'temporarily unavailable' } }));
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(bixuReply) } }] }));
    });
  }).listen(0, '127.0.0.1');
  await once(groqServer, 'listening');

  const geminiUrl = 'http://127.0.0.1:' + (geminiServer.address() as AddressInfo).port;
  const groqUrl = 'http://127.0.0.1:' + (groqServer.address() as AddressInfo).port + '/v1';
  Object.assign(process.env, {
    GEMINI_API_KEY: 'test-gemini-key',
    GEMINI_TEXT_MODEL: 'primary-model',
    GEMINI_FALLBACK_TEXT_MODEL: 'gemini-3.5-flash',
    GEMINI_BASE_URL: geminiUrl,
    GROQ_API_KEY: 'test-groq-key',
    GROQ_BIXU_MODEL: 'openai/gpt-oss-120b',
    GROQ_BASE_URL: groqUrl,
    SESSION_SECRET: 'test-secret-that-is-long-enough-1234567890',
    DATABASE_URL: '',
    FIREBASE_PROJECT_ID: '',
  });

  const { start } = await import('./helpers');
  const t = await start();
  try {
    const token = (await t.call('POST', '/auth/demo', undefined, {})).body.token;
    const ask = () => t.call('POST', '/bixu/chat', token, { message: 'Help me shape a hackathon MVP.' });

    const gemini = await ask();
    assert.equal(gemini.status, 200);
    assert.equal(gemini.body.mode, 'gemini');
    assert.equal(gemini.body.model, 'gemini-3.5-flash');
    assert.ok(geminiModels.includes('primary-model'));
    assert.ok(geminiModels.includes('gemini-3.5-flash'));

    geminiDown = true;
    const groq = await ask();
    assert.equal(groq.status, 200);
    assert.equal(groq.body.mode, 'groq');
    assert.equal(groq.body.model, 'openai/gpt-oss-120b');

    groqDown = true;
    const rules = await ask();
    assert.equal(rules.status, 200);
    assert.equal(rules.body.mode, 'rules');
    assert.match(rules.body.notice, /built-in guidance/i);
  } finally {
    await t.stop();
    geminiServer.close();
    groqServer.close();
  }
});
