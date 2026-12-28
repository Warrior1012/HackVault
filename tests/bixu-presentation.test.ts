import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers';

process.env.SESSION_SECRET = 'bixu-presentation-test-secret-123456789';
process.env.DATABASE_URL = '';
process.env.GEMINI_API_KEY = '';
process.env.GROQ_API_KEY = '';
process.env.OPENROUTER_API_KEY = '';
process.env.NVIDIA_API_KEY = '';
process.env.FIREBASE_PROJECT_ID = '';

test('PPTX/PDF generation round-trips through safe parsers and rehearsal metrics stay non-diagnostic', async () => {
  const { buildPptx, buildPdf, buildSlidesPdf, inspectPresentation, analyseRehearsal, generateFreshDeck } = await import('../server/bixu-presentation');
  const pptx = buildPptx('Campus Impact', [
    { title: 'The problem', bullets: ['Food waste happens daily', 'Local shelters lack reliable pickup'] },
    { title: 'The solution', bullets: ['Predict surplus', 'Coordinate verified collection'] },
  ]);
  assert.equal(pptx.readUInt32LE(0), 0x04034b50);
  const parsed = inspectPresentation('campus-impact.pptx', pptx);
  assert.equal(parsed.type, 'pptx');
  assert.equal(parsed.slideCount, 2);
  assert.match(parsed.extractedText, /The problem/);
  assert.match(parsed.extractedText, /Coordinate verified collection/);

  const pdf = buildPdf('Bixu Review', [
    { heading: 'Summary', body: 'A practical presentation review.' },
    { heading: 'Next step', body: 'Use evidence and one clear message per slide.' },
  ]);
  assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
  const pdfParsed = inspectPresentation('bixu-review.pdf', pdf);
  assert.equal(pdfParsed.type, 'pdf');
  assert.match(pdfParsed.extractedText, /A practical presentation review/);

  const slidesPdf = buildSlidesPdf('Campus Impact', [
    { title: 'The problem', bullets: ['Food waste happens daily', 'Local shelters need reliable pickup'] },
    { title: 'The solution', bullets: ['Coordinate verified collection', 'Measure actual outcomes'] },
  ]);
  assert.equal(slidesPdf.subarray(0, 5).toString('ascii'), '%PDF-');
  const slidePdfParsed = inspectPresentation('campus-impact.pdf', slidesPdf);
  assert.equal(slidePdfParsed.slideCount, 2);
  assert.match(slidePdfParsed.extractedText, /Food waste happens daily/);

  const fresh = await generateFreshDeck({
    title: 'Campus Impact', brief: 'A project that helps campus cafeterias coordinate safe surplus food donations with verified community partners. The pilot will start with two cafeterias and measure accepted pickups.', audience: 'Hackathon judges', slideCount: 7, durationMinutes: 5, style: 'modern',
  });
  assert.equal(fresh.provider, 'rules');
  assert.equal(fresh.deck.slides.length, 7);
  assert.match(fresh.notice, /structured starter deck/i);

  const metrics = analyseRehearsal('Um, this is basically my project. We help students find food.', 30);
  assert.equal(metrics.wordsPerMinute, 22);
  assert.ok(metrics.fillerCount >= 2);
  assert.match(metrics.notice, /does not detect or diagnose/i);
});

test('Bixu presentation workspace stores documents privately, exports files and requires rehearsal consent', async () => {
  const { buildPptx } = await import('../server/bixu-presentation');
  const t = await start();
  try {
    const owner = (await t.call('POST', '/auth/register', undefined, {
      email: 'presenter@test.dev', password: 'password123', name: 'Presenter',
    })).body.token;
    const other = (await t.call('POST', '/auth/demo', undefined, {})).body.token;
    assert.equal((await t.call('GET', '/bixu/presentation/preferences', owner)).body.autoMemoryEnabled, false);
    assert.equal((await t.call('PUT', '/bixu/presentation/preferences', owner, { autoMemoryEnabled: true })).body.autoMemoryEnabled, true);

    const source = buildPptx('Demo deck', [
      { title: 'Problem', bullets: ['Students cannot find verified opportunities'] },
      { title: 'Solution', bullets: ['One trusted discovery workspace'] },
    ]);
    const uploaded = await t.call('POST', '/bixu/presentation/documents?filename=demo.pptx', owner, source);
    assert.equal(uploaded.status, 201);
    assert.equal(uploaded.body.review.provider, 'rules');
    const documentId = uploaded.body.id;
    assert.equal((await t.call('GET', '/bixu/presentation/documents/' + documentId, owner)).status, 200);
    assert.equal((await t.call('GET', '/bixu/presentation/documents/' + documentId, other)).status, 404);
    assert.equal((await t.call('GET', '/bixu/presentation/documents/' + documentId + '/download', other)).status, 404);

    const generated = await t.call('POST', '/bixu/presentation/documents/' + documentId + '/generate', owner, { format: 'pdf' });
    assert.equal(generated.status, 201);
    assert.equal((await t.call('GET', '/bixu/presentation/documents/' + generated.body.id + '/download', owner)).status, 200);
    const script = await t.call('POST', '/bixu/presentation/documents/' + documentId + '/generate', owner, { format: 'script' });
    assert.equal(script.status, 201);
    const redesigned = await t.call('POST', '/bixu/presentation/documents/' + documentId + '/generate', owner, { format: 'pptx' });
    assert.equal(redesigned.status, 201);
    assert.equal((await t.call('GET', '/bixu/presentation/documents', owner)).body.length, 4);

    const noConsent = await t.call('POST', '/bixu/presentation/generate', owner, {
      consent: false, title: 'Campus Impact',
      brief: 'A project that helps campus cafeterias coordinate safe surplus food donations with verified community partners.',
      audience: 'Hackathon judges', slideCount: 8, durationMinutes: 5, style: 'modern',
    });
    assert.equal(noConsent.status, 400);

    const newDeck = await t.call('POST', '/bixu/presentation/generate', owner, {
      consent: true, title: 'Campus Impact',
      brief: 'A project that helps campus cafeterias coordinate safe surplus food donations with verified community partners. The pilot starts with two cafeterias and will measure accepted pickups and reliable delivery.',
      audience: 'Hackathon judges', slideCount: 6, durationMinutes: 5, style: 'modern',
    });
    assert.equal(newDeck.status, 201);
    assert.equal(newDeck.body.files.length, 3);
    assert.equal(newDeck.body.provider, 'rules');
    assert.equal((await t.call('GET', '/bixu/presentation/documents/' + newDeck.body.files[0].id + '/download', owner)).status, 200);
    assert.equal((await t.call('GET', '/bixu/presentation/documents/' + newDeck.body.files[1].id + '/download', other)).status, 404);
    assert.equal((await t.call('GET', '/bixu/presentation/documents', owner)).body.length, 7);

    const denied = await t.call('POST', '/bixu/presentation/rehearsal', owner, {
      consent: false, transcript: 'A short presentation rehearsal transcript.', durationSeconds: 30,
    });
    assert.equal(denied.status, 400);
    const accepted = await t.call('POST', '/bixu/presentation/rehearsal', owner, {
      consent: true, transcript: 'This is my presentation. We built a prototype and tested it with students.', durationSeconds: 30,
    });
    assert.equal(accepted.status, 200);
    assert.match(accepted.body.notice, /does not detect or diagnose/i);

    const memories = await t.call('GET', '/bixu/memory', owner);
    assert.equal(memories.status, 200);
    assert.ok(memories.body.some((m: any) => m.title.includes('Presentation context')));

    assert.equal((await t.call('DELETE', '/bixu/presentation/documents/' + documentId, owner)).status, 200);
    assert.equal((await t.call('GET', '/bixu/presentation/documents/' + documentId, owner)).status, 404);
  } finally {
    await t.stop();
  }
});
