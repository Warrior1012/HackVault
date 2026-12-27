import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers';

process.env.SESSION_SECRET = 'test-secret-that-is-long-enough-1234567890';
process.env.GEMINI_API_KEY = '';
process.env.DATABASE_URL = '';
process.env.FIREBASE_PROJECT_ID = '';

test('Bixu chat rate limit is enforced by the shared database', async () => {
  const t = await start();
  try {
    const token = (await t.call('POST', '/auth/demo', undefined, {})).body.token;
    let threadId: string | undefined;
    for (let i = 0; i < 12; i++) {
      const response = await t.call('POST', '/bixu/chat', token, { threadId, message: 'Help me plan a hackathon MVP' });
      assert.equal(response.status, 200);
      threadId = response.body.threadId;
    }
    const blocked = await t.call('POST', '/bixu/chat', token, { threadId, message: 'One more request' });
    assert.equal(blocked.status, 429);
    assert.match(blocked.body.error, /Bixu is busy/);
  } finally { await t.stop(); }
});
