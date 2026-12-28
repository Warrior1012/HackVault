import { randomUUID } from 'node:crypto';
import express, { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { Db } from './db';
import { config } from './config';
import { compatibleBixu, geminiBixu, geminiExtractIdea, type BixuCompatibleProvider, type BixuReply } from './ai';
import { extractProjectText } from './project-inspector';
import { detectBixuTask, routeForBixuTask } from './bixu-routing';
import { HttpError } from './errors';
import { rateLimit } from './rate-limit';
import { bixuPresentationRouter } from './bixu-presentation';

const MAX_UPLOAD = 5 * 1024 * 1024;
const messageSchema = z.object({
  threadId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(4000),
});
const memorySchema = z.object({
  consent: z.literal(true),
  title: z.string().trim().min(2).max(120),
  summary: z.string().trim().min(20).max(2000),
});

type ProjectContext = {
  title: string; event: string; year: number; achievement: string; domain: string;
  problem: string; features: string[]; tech: string[]; isDemo: boolean; sourceUrl: string | null;
};

function ruleReply(message: string, projects: ProjectContext[]): BixuReply {
  const q = message.toLowerCase();
  let answer: string;
  let takeaways: string[] = [];
  let followUps = ['Turn this into a 60-second pitch', 'Create a realistic 24-hour MVP plan', 'Give me judge-style questions'];
  if (/ppt|presentation|slides|deck/.test(q)) {
    answer = 'For a hackathon PPT, tell one clear story instead of filling slides with paragraphs. A strong 8-slide flow is:';
    takeaways = [
      '1. Title: project name, one-line promise, team and event.',
      '2. Problem: who faces it, when, and why current options fail. Use one verified data point only if you have its source.',
      '3. Solution: show the product in one sentence and one simple diagram.',
      '4. Product demo: 2–3 screenshots or a short live flow. Show the working path, not every screen.',
      '5. How it works: architecture, data flow and the technologies actually used.',
      '6. Differentiation: compare alternatives honestly and explain your specific trade-off.',
      '7. Impact and feasibility: target users, measurable pilot metric, constraints and next milestone.',
      '8. Team and ask: who built what, what works today, and what you need next.',
    ];
  } else if (/winning|winner|idea|ideas|ideathon/.test(q)) {
    answer = 'I can help you generate competitive directions, but no idea can be guaranteed to win. Start with a specific user and a painful, demonstrable problem. Use these as prompts to validate, not as claims that they are original:';
    const ideas = /climate|environment|sustain|energy|water|waste/.test(q)
      ? [
          'Campus food-waste exchange: predict surplus windows and coordinate verified pickup between cafeterias and local NGOs.',
          'Water-leak evidence map: let residents submit geotagged photos and track verified repair status by ward.',
          'Small-campus energy coach: detect unusual meter usage and show practical, explainable savings actions.',
          'Heat-safe commute planner: map shaded routes and cooling points using verified local observations.',
          'Reusable packaging loop: track container deposits and returns for a small campus or market pilot.',
        ]
      : /health|clinic|patient|medical/.test(q)
      ? [
          'Clinic follow-up navigator: help patients remember appointments and prepare questions for their clinician.',
          'Medicine stock visibility: let clinics report stockouts and help nearby facilities coordinate availability.',
          'Accessible discharge companion: turn clinician-approved instructions into plain-language checklists.',
          'Rural care referral tracker: show referral status and missing paperwork without making clinical decisions.',
          'Caregiver coordination board: share non-diagnostic task reminders with explicit patient permission.',
        ]
      : /education|student|school|learn/.test(q)
      ? [
          'Offline lab simulator: let students practise a constrained experiment and submit a reproducible lab log.',
          'Peer skill exchange: match students for short, structured sessions based on skills they offer and need.',
          'Assignment feedback map: cluster anonymous questions so teachers can spot confusing topics.',
          'Accessible campus navigator: map verified step-free routes, ramps and lift outages.',
          'Micro-internship board: connect local organisations with student teams for tightly scoped projects.',
        ]
      : [
          'Queue transparency tool: give small service centres live wait estimates and a fair token workflow.',
          'Accessibility issue map: collect verified barriers with status tracking and responsible-owner follow-up.',
          'Local repair and borrow network: match nearby residents with repair skills and underused equipment.',
          'Community document explainer: answer questions from approved local documents with paragraph citations.',
          'Small-business stockout predictor: flag recurring stock gaps using a shop’s own historical records.',
        ];
    takeaways = ideas;
  } else if (/pitch|demo|presentation|judge|questions/.test(q)) {
    answer = 'Use a short, evidence-led demo: problem → user → working flow → measurable result → limitations. Rehearse the demo on a clean account and prepare a fallback recording.';
    takeaways = ['Open with the user pain, not the technology stack.', 'Show one end-to-end workflow in under 90 seconds.', 'State what is implemented versus mocked or planned.', 'Prepare answers about data sources, privacy, cost, failure modes and competitors.'];
  } else if (/roadmap|mvp|build|architecture|tech stack/.test(q)) {
    answer = 'Scope the MVP around one end-to-end user journey. Build the data contract and failure states before polishing secondary features.';
    takeaways = ['Define one target user and one measurable job-to-be-done.', 'Ship the smallest working vertical slice first.', 'Use deterministic logic for validation, permissions and scoring.', 'Use AI only for language tasks, with structured output and human confirmation.', 'Add logs, rate limits, privacy controls and a demo fallback.'];
  } else {
    answer = 'I can help with hackathon ideation, project validation, MVP planning, PPTs, pitches, demos, judge preparation, UI/UX and product strategy. I do not have enough indexed evidence to make a factual claim about a specific event or winner yet.';
    takeaways = ['Tell me the event theme, time limit and judging rubric.', 'Share your target user and the problem you want to solve.', 'Tell me what is already working and what is still a mockup.', 'I will separate verified project evidence from general recommendations.'];
  }
  const sources = projects.slice(0, 4).map((p) => ({
    title: p.title,
    reason: p.isDemo ? 'Fictional bundled example; useful only as a format reference, not as a real winner.' : `Indexed ${p.domain} project record from ${p.event} (${p.year}).`,
  }));
  return { answer, takeaways, sources, followUps };
}

export function bixuRouter(db: Db, auth: RequestHandler) {
  const r = Router();
  const upload = express.raw({ type: () => true, limit: MAX_UPLOAD });
  const cleanExpired = async (uid: string) => db.asUser(uid, async (q) => {
    await q("DELETE FROM bixu_threads WHERE user_id=$1 AND updated_at < now() - interval '24 hours'", [uid]);
    await q("DELETE FROM bixu_messages WHERE user_id=$1 AND created_at < now() - interval '24 hours'", [uid]);
  });
  r.use(auth);
  r.use('/presentation', bixuPresentationRouter(db));

  r.get('/threads/:id/messages', async (req, res) => {
    const uid = req.user!.id;
    await cleanExpired(uid);
    const rows = await db.asUser(uid, async (q) => q(
      'SELECT id, role, content, sources, created_at FROM bixu_messages WHERE thread_id=$1 ORDER BY created_at ASC LIMIT 60',
      [req.params.id]));
    res.json(rows.map((m) => ({ ...m, createdAt: new Date(m.created_at).toISOString() })));
  });

  r.delete('/threads/:id', async (req, res) => {
    const uid = req.user!.id;
    await db.asUser(uid, async (q) => q('DELETE FROM bixu_threads WHERE id=$1', [req.params.id]));
    res.json({ ok: true });
  });

  r.post('/chat', rateLimit(db, 12, 60_000, 'bixu-chat', 'Bixu is busy. Please wait a minute.'), async (req, res) => {
    const uid = req.user!.id;
    await cleanExpired(uid);
    const input = messageSchema.parse(req.body);
    const threadId = input.threadId ?? randomUUID();
    const thread = await db.asUser(uid, async (q) => {
      if (input.threadId) {
        const [found] = await q('SELECT id FROM bixu_threads WHERE id=$1', [threadId]);
        if (!found) throw new HttpError(404, 'Bixu conversation not found or expired');
      } else {
        await q('INSERT INTO bixu_threads (id,user_id) VALUES ($1,$2)', [threadId, uid]);
      }
      const history = await q<{ role: 'user' | 'assistant'; content: string }>(
        'SELECT role,content FROM bixu_messages WHERE thread_id=$1 ORDER BY created_at DESC LIMIT 12', [threadId]);
      const memories = await q<{ title: string; summary: string }>(
        'SELECT title,summary FROM bixu_memories ORDER BY created_at DESC LIMIT 8');
      const [preferences] = await q<{ auto_memory_enabled: boolean }>(
        'SELECT auto_memory_enabled FROM bixu_preferences WHERE user_id=$1', [uid]);
      return { history: history.reverse(), memories, autoMemoryEnabled: Boolean(preferences?.auto_memory_enabled) };
    });
    const terms = input.message.split(/\s+/).filter((x) => x.length > 2).slice(0, 8).join(' ');
    const projects = await db.q<ProjectContext>(
      `SELECT p.title,e.name event,p.year,p.achievement,p.domain,p.problem,p.features,p.tech,p.is_demo "isDemo",p.source_url "sourceUrl"
       FROM projects p JOIN hackathon_events e ON e.id=p.event_id
       WHERE p.search @@ websearch_to_tsquery('english',$1)
          OR p.title ILIKE '%'||$1||'%'
       ORDER BY p.is_demo ASC,p.year DESC LIMIT 8`, [terms || input.message]);
    const bixuInput = {
      message: input.message, history: thread.history, projects,
      memories: thread.memories.map((m) => `${m.title}: ${m.summary}`),
      autoMemoryEnabled: thread.autoMemoryEnabled,
    };
    const task = detectBixuTask(input.message);
    const route = routeForBixuTask(task, config.nvidiaDemoEnabled && Boolean(config.nvidiaKey));
    const hasProviderKey = (provider: 'gemini' | BixuCompatibleProvider): boolean => {
      if (provider === 'gemini') return Boolean(config.geminiKey);
      if (provider === 'groq') return Boolean(config.groqKey);
      if (provider === 'openrouter') return Boolean(config.openRouterKey);
      return Boolean(config.nvidiaKey && config.nvidiaDemoEnabled);
    };
    const configuredSteps = route.filter((step) => hasProviderKey(step.provider));
    let mode: 'gemini' | BixuCompatibleProvider | 'rules' = 'rules';
    let model = 'built-in rules';
    let notice: string | undefined;
    let reply: BixuReply | undefined;

    for (const step of configuredSteps) {
      try {
        if (step.provider === 'gemini') {
          const generated = await geminiBixu(bixuInput, [step.model]);
          reply = generated.reply;
          model = generated.model;
        } else {
          reply = await compatibleBixu(bixuInput, step.provider, step.model);
          model = step.model;
        }
        mode = step.provider;
        break;
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        console.error('Bixu route ' + task + ' via ' + step.provider + '/' + step.model + ' failed:', detail.slice(0, 700));
      }
    }

    if (!reply) {
      reply = ruleReply(input.message, projects);
      mode = 'rules';
      notice = configuredSteps.length
        ? 'Configured AI route steps were unavailable. This answer uses built-in guidance and retrieved records instead.'
        : 'No enabled AI provider is configured. Add a free-tier provider key to the backend environment to enable AI replies.';
    } else {
      const selectedIndex = route.findIndex((step) => step.provider === mode && step.model === model);
      if (selectedIndex > 0) notice = 'Bixu classified this as ' + task.replace(/_/g, ' ') + ' and switched to ' + mode + ' (' + model + ') after an earlier route step was unavailable.';
    }

    const stored = await db.asUser(uid, async (q) => {
      const userId = randomUUID(), assistantId = randomUUID();
      await q('INSERT INTO bixu_messages (id,thread_id,user_id,role,content,sources) VALUES ($1,$2,$3,$4,$5,$6)',
        [userId, threadId, uid, 'user', input.message, JSON.stringify([])]);
      await q('INSERT INTO bixu_messages (id,thread_id,user_id,role,content,sources) VALUES ($1,$2,$3,$4,$5,$6)',
        [assistantId, threadId, uid, 'assistant', reply.answer, JSON.stringify(reply.sources)]);
      if (thread.autoMemoryEnabled) {
        const candidates = (reply.memoryCandidates ?? []).slice(0, 2);
        for (const candidate of candidates) {
          const combined = candidate.title + ' ' + candidate.summary;
          const sensitive = /password|passcode|api[ _-]?key|access token|secret|private key|credit card|bank account|medical|diagnos|medication|religion|political party|sexual orientation|trauma|self[- ]harm/i.test(combined);
          if (sensitive || candidate.summary.trim().length < 20) continue;
          const title = candidate.title.trim().slice(0, 120);
          const summary = candidate.summary.trim().slice(0, 2000);
          const [existing] = await q('SELECT id FROM bixu_memories WHERE user_id=$1 AND lower(title)=lower($2) AND lower(summary)=lower($3) LIMIT 1', [uid, title, summary]);
          if (!existing) await q(
            'INSERT INTO bixu_memories (id,user_id,title,summary,consent_at) VALUES ($1,$2,$3,$4,now())',
            [randomUUID(), uid, title, summary],
          );
        }
      }
      await q('UPDATE bixu_threads SET updated_at=now() WHERE id=$1', [threadId]);
      return { userId, assistantId };
    });
    res.json({ threadId, ...reply, mode, task, notice, model, messageIds: stored });
  });

  r.get('/memory', async (req, res) => {
    const rows = await db.asUser(req.user!.id, (q) =>
      q('SELECT id,title,summary,created_at FROM bixu_memories ORDER BY created_at DESC'));
    res.json(rows.map((m) => ({ ...m, createdAt: new Date(m.created_at).toISOString() })));
  });

  r.post('/memory', async (req, res) => {
    const uid = req.user!.id, m = memorySchema.parse(req.body);
    const [row] = await db.asUser(uid, (q) => q(
      'INSERT INTO bixu_memories (id,user_id,title,summary,consent_at) VALUES ($1,$2,$3,$4,now()) RETURNING id,title,summary,created_at',
      [randomUUID(), uid, m.title, m.summary]));
    res.status(201).json({ ...row, createdAt: new Date(row.created_at).toISOString() });
  });

  r.delete('/memory/:id', async (req, res) => {
    await db.asUser(req.user!.id, (q) => q('DELETE FROM bixu_memories WHERE id=$1', [req.params.id]));
    res.json({ ok: true });
  });

  r.post('/inspect', rateLimit(db, 6, 60_000, 'bixu-inspect', 'Too many project inspections. Wait a minute and try again.'), upload, async (req, res) => {
    if (!config.geminiKey) throw new HttpError(503, 'Automatic project extraction needs GEMINI_API_KEY. Bixu chat still works in rules mode.');
    const filename = z.string().trim().min(1).max(200).parse(req.query.filename);
    const bytes = req.body as Buffer;
    if (!Buffer.isBuffer(bytes)) throw new HttpError(400, 'Upload a ZIP or text file');
    const source = extractProjectText(filename, bytes);
    let extracted;
    try {
      try { extracted = await geminiExtractIdea(source, config.geminiFallbackTextModel); }
      catch { extracted = await geminiExtractIdea(source, config.textModel); }
    } catch (e) {
      console.error('Bixu project extraction failed:', (e as Error).message);
      throw new HttpError(502, 'Gemini could not safely extract this project. Try a clearer README or TXT brief; no fields were guessed.');
    }
    res.json({ ...extracted, mode: 'gemini', notice: 'Fields are only prefilled when Gemini supplied a quote found verbatim in your uploaded files. Review and edit every field before analysis. The upload is processed in memory and is not saved.' });
  });

  return r;
}
