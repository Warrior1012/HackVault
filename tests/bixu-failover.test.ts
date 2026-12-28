import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

test('Bixu fails over through Gemini, Groq, Mistral, NVIDIA, OpenRouter, then rules', async () => {
  let geminiDown = false;
  let groqDown = false;
  let mistralDown = false;
  let nvidiaDown = false;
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
    if (model === 'primary-model' || geminiDown) {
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
  const mistralServer = createCompatibleServer(() => mistralDown);
  const nvidiaServer = createCompatibleServer(() => nvidiaDown);
  const openRouterServer = createCompatibleServer(() => openRouterDown);
  const servers = [geminiServer, groqServer, mistralServer, nvidiaServer, openRouterServer];
  await Promise.all(servers.map((server) => once(server, 'listening')));

  const rootUrl = (server: Server) => 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const baseUrl = (server: Server) => rootUrl(server) + '/v1';
  Object.assign(process.env, {
    GEMINI_API_KEY: 'test-gemini-key',
    GEMINI_TEXT_MODEL: 'primary-model',
    GEMINI_FALLBACK_TEXT_MODEL: 'gemini-3.5-flash',
    GEMINI_BASE_URL: rootUrl(geminiServer),
    GROQ_API_KEY: 'test-groq-key',
    GROQ_BIXU_MODEL: 'openai/gpt-oss-120b',
    GROQ_BASE_URL: baseUrl(groqServer),
    MISTRAL_API_KEY: 'test-mistral-key',
    MISTRAL_BIXU_MODEL: 'mistral-test',
    MISTRAL_BASE_URL: baseUrl(mistralServer),
    NVIDIA_API_KEY: 'test-nvidia-key',
    NVIDIA_BIXU_MODEL: 'nvidia-test',
    NVIDIA_BASE_URL: baseUrl(nvidiaServer),
    OPENROUTER_API_KEY: 'test-openrouter-key',
    OPENROUTER_BIXU_MODEL: 'openrouter-test',
    OPENROUTER_BASE_URL: baseUrl(openRouterServer),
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
    assert.equal(gemini.body.model, 'gemini-3.5-flash');
    assert.ok(geminiModels.includes('primary-model'));
    assert.ok(geminiModels.includes('gemini-3.5-flash'));

    geminiDown = true;
    const groq = await ask();
    assert.equal(groq.status, 200);
    assert.equal(groq.body.mode, 'groq');
    assert.equal(groq.body.model, 'openai/gpt-oss-120b');

    groqDown = true;
    const mistral = await ask();
    assert.equal(mistral.status, 200);
    assert.equal(mistral.body.mode, 'mistral');
    assert.equal(mistral.body.model, 'mistral-test');

    mistralDown = true;
    const nvidia = await ask();
    assert.equal(nvidia.status, 200);
    assert.equal(nvidia.body.mode, 'nvidia');
    assert.equal(nvidia.body.model, 'nvidia-test');

    nvidiaDown = true;
    const openRouter = await ask();
    assert.equal(openRouter.status, 200);
    assert.equal(openRouter.body.mode, 'openrouter');
    assert.equal(openRouter.body.model, 'openrouter-test');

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
