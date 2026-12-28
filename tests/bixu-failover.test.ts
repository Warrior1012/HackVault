import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

test('Bixu dynamically routes and falls back only to the free model allowlist', async () => {
  let geminiDown = false, groqDown = false, openRouterDown = false;
  const geminiModels: string[] = [];
  const response = { answer: 'Build one measurable user journey.', takeaways: ['Name the user'], sources: [], followUps: ['Make an MVP plan'] };
  const geminiServer = createServer((req, res) => {
    const model = req.url?.match(/\/models\/([^:]+):generateContent/)?.[1] ?? 'unknown';
    geminiModels.push(model);
    if (model === 'gemini-3.8-flash' || geminiDown) {
      res.writeHead(503, { 'content-type': 'application/json' });
      return void res.end(JSON.stringify({ error: { message: 'temporarily unavailable', status: 'UNAVAILABLE' } }));
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(response) }] } }] }));
  }).listen(0, '127.0.0.1');
  const compatible = (down: () => boolean): Server => createServer((_req, res) => {
    if (down()) { res.writeHead(503); return void res.end('temporarily unavailable'); }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(response) } }] }));
  }).listen(0, '127.0.0.1');
  const groqServer=compatible(()=>groqDown), openServer=compatible(()=>openRouterDown);
  const servers=[geminiServer,groqServer,openServer];
  await Promise.all(servers.map(s=>once(s,'listening')));
  const root=(s:Server)=>'http://127.0.0.1:'+(s.address() as AddressInfo).port;
  Object.assign(process.env,{
    GEMINI_API_KEY:'test-gemini', GEMINI_TEXT_MODEL:'gemini-3.8-flash',
    GEMINI_FALLBACK_TEXT_MODEL:'gemini-3.5-flash-lite', GEMINI_BASE_URL:root(geminiServer),
    GROQ_API_KEY:'test-groq', GROQ_BASE_URL:root(groqServer)+'/v1',
    OPENROUTER_API_KEY:'test-openrouter', OPENROUTER_BASE_URL:root(openServer)+'/v1',
    OPENROUTER_BIXU_MODEL:'openai/gpt-oss-120b', GROQ_BIXU_MODEL:'qwen/qwen3.6-27b',
    NVIDIA_API_KEY:'test-nvidia', BIXU_NVIDIA_DEMO_ENABLED:'false',
    SESSION_SECRET:'test-secret-that-is-long-enough-1234567890', DATABASE_URL:'', FIREBASE_PROJECT_ID:'',
  });
  const {start}=await import('./helpers');
  const t=await start();
  try{
    const token=(await t.call('POST','/auth/demo',undefined,{})).body.token;
    const ask=()=>t.call('POST','/bixu/chat',token,{message:'Hi Bixu'});
    const fast=await ask();
    assert.equal(fast.status,200); assert.equal(fast.body.mode,'groq');
    assert.equal(fast.body.task,'casual_chat'); assert.equal(fast.body.model,'qwen/qwen3.8-27b');
    groqDown=true;
    const lite=await ask();
    assert.equal(lite.body.mode,'gemini'); assert.equal(lite.body.model,'gemini-3.5-flash-lite');
    assert.ok(geminiModels.includes('gemini-3.5-flash-lite'));
    geminiDown=true;
    const open=await ask();
    assert.equal(open.body.mode,'openrouter'); assert.equal(open.body.model,'google/gemma-4-31b-it:free');
    openRouterDown=true;
    const rules=await ask();
    assert.equal(rules.body.mode,'rules'); assert.match(rules.body.notice,/built-in guidance/i);
  }finally{await t.stop();for(const s of servers)s.close();}
});
