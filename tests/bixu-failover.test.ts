import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

test('Bixu uses only Gemini, Groq Free-plan and OpenRouter :free before rules', async () => {
  let geminiDown = false;
  let groqDown = false;
  let openRouterDown = false;
  const geminiModels: string[] = [];
  const bixuReply = {
    answer: 'Start with one user pain, then prove the workflow with a small measurable pilot.',
    takeaways: ['Name the target user', 'Show one end-to-end demo'],
    sources: [],
    followUps: ['Turn this into an MVP plan'],
  };

  const geminiServer = createServer((req, res) => {
    const match = req.url?.match(/\/models\/([^:]+):generateContent/);
    const model = match?.[1] ?? 'unknown';
    geminiModels.push(model);
    if (model === 'gemini-3.8-flash' || geminiDown) {
      res.writeHead(503, { 'content-type': 'application/json' });
      return void res.end(JSON.stringify({ error: { message: 'temporarily unavailable', status: 'UNAVAILABLE' } }));
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(bixuReply) }] } }] }));
  }).listen(0, '127.0.0.1');

  const createCompatibleServer = (isDown: () => boolean): Server => createServer((req, res) => {
    if (isDown()) {
      res.writeHead(503, { 'content-type': 'application/json' });
      return void res.end(JSON.stringify({ error: { message: 'temporarily unavailable' } }));
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(bixuReply) } }] }));
  }).listen(0, '127.0.0.1');

  const groqServer = createCompatibleServer(() => groqDown);
  const openRouterServer = createCompatibleServer(() => openRouterDown);
  const servers = [geminiServer, groqServer, openRouterServer];
  await Promise.all(servers.map((server) => once(server, 'listening')));

  const rootUrl = (server: Server) => 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const baseUrl = (server: Server) => rootUrl(server) + '/v1';
  Object.assign(process.env, {
    GEMINI_API_KEY: 'test-gemini-key',
    GEMINI_TEXT_MODEL: 'gemini-3.8-flash',
    GEMINI_FALLBACK_TEXT_MODEL: 'gemini-3.5-flash-lite',
    GEMINI_BASE_URL: rootUrl(geminiServer),
    GROQ_API_KEY: 'test-groq-key',
    GROQ_BASE_URL: baseUrl(groqServer),
    OPENROUTER_API_KEY: 'test-openrouter-key',
    OPENROUTER_BASE_URL: baseUrl(openRouterServer),
    // Deliberately try to request a paid OpenRouter model. Runtime config must ignore it.
    OPENROUTER_BIXU_MODEL: 'openai/gpt-oss-120b',
    BIXU_PROVIDER_ORDER: 'gemini,groq,mistral,nvidia,openrouter',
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
    assert.equal(gemini.body.model, 'gemini-3.5-flash-lite');
    assert.ok(geminiModels.includes('gemini-3.8-flash'));
    assert.ok(geminiModels.includes('gemini-3.5-flash-lite'));

    geminiDown = true;
    const groq = await ask();
    assert.equal(groq.status, 200);
    assert.equal(groq.body.mode, 'groq');
    assert.equal(groq.body.model, 'openai/gpt-oss-120b');

    groqDown = true;
    const openRouter = await ask();
    assert.equal(openRouter.status, 200);
    assert.equal(openRouter.body.mode, 'openrouter');
    assert.equal(openRouter.body.model, 'openai/gpt-oss-120b:free');

    openRouterDown = true;
    const rules = await ask();
    assert.equal(rules.status, 200);
    assert.equal(rules.body.mode, 'rules');
    assert.match(rules.body.notice, /built-in guidance/i);
  } finally {
    await t.stop();
    for (const server of servers) server.close();
  }
});
