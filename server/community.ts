import { randomUUID } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { Db } from './db';
import { HttpError } from './errors';

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  handle: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/, 'Use letters, numbers and underscores'),
  bio: z.string().trim().max(500),
  avatarKey: z.enum(['orbit','comet','nebula','planet','rocket','spark']),
  skills: z.array(z.string().trim().min(1).max(40)).max(12),
  interests: z.array(z.string().trim().min(1).max(40)).max(12),
  lookingForTeam: z.boolean(),
  discoverable: z.boolean(),
});
const requestSchema = z.object({ toUserId: z.string().min(3).max(160), message: z.string().trim().min(10).max(500), eventName: z.string().trim().max(120).default('') });
const messageSchema = z.object({ body: z.string().trim().min(1).max(3000) });

export function communityRouter(db: Db, auth: RequestHandler) {
  const r = Router();
  const recent = new Map<string, number[]>();
  const allow = (uid: string, max: number) => {
    const now = Date.now(), hits = (recent.get(uid) ?? []).filter((t) => now - t < 60_000);
    if (hits.length >= max) throw new HttpError(429, 'You are sending requests too quickly. Please wait a minute.');
    recent.set(uid, [...hits, now]);
  };
  r.use(auth);

  r.get('/profile', async (req, res) => {
    const uid = req.user!.id;
    const [p] = await db.q('SELECT id,name,email,handle,bio,avatar_key "avatarKey",skills,interests,looking_for_team "lookingForTeam",discoverable FROM users WHERE id=$1', [uid]);
    res.json(p);
  });

  r.put('/profile', async (req, res) => {
    const uid = req.user!.id, p = profileSchema.parse(req.body);
    try {
      await db.q(`UPDATE users SET name=$2,handle=$3,bio=$4,avatar_key=$5,skills=$6,interests=$7,updated_at=now(),
        looking_for_team=$8,discoverable=$9 WHERE id=$1`,
        [uid,p.name,p.handle.toLowerCase(),p.bio,p.avatarKey,p.skills,p.interests,p.lookingForTeam,p.discoverable]);
    } catch (e: any) {
      if (e?.code === '23505') throw new HttpError(409, 'That username is already taken');
      throw e;
    }
    const [saved] = await db.q('SELECT id,name,email,handle,bio,avatar_key "avatarKey",skills,interests,looking_for_team "lookingForTeam",discoverable FROM users WHERE id=$1', [uid]);
    res.json(saved);
  });

  r.get('/teammates', async (req, res) => {
    const uid = req.user!.id;
    const q = z.string().trim().max(100).default('').parse(req.query.q ?? '');
    const rows = await db.q(`SELECT id,name,handle,bio,avatar_key "avatarKey",skills,interests
      FROM users WHERE id<>$1 AND discoverable=true AND looking_for_team=true
      AND ($2='' OR name ILIKE '%'||$2||'%' OR handle ILIKE '%'||$2||'%' OR bio ILIKE '%'||$2||'%'
        OR EXISTS (SELECT 1 FROM unnest(skills || interests) AS skill(value) WHERE skill.value ILIKE '%'||$2||'%'))
      ORDER BY updated_at DESC NULLS LAST, name LIMIT 60`, [uid,q]);
    res.json(rows);
  });

  r.post('/requests', async (req, res) => {
    const uid = req.user!.id, input = requestSchema.parse(req.body);
    allow(uid, 10);
    if (uid === input.toUserId) throw new HttpError(400, 'You cannot send a request to yourself');
    const [target] = await db.q('SELECT id FROM users WHERE id=$1 AND discoverable=true AND looking_for_team=true', [input.toUserId]);
    if (!target) throw new HttpError(404, 'This builder is not currently discoverable');
    const [existing] = await db.q(`SELECT id,status FROM team_requests WHERE
      ((from_user_id=$1 AND to_user_id=$2) OR (from_user_id=$2 AND to_user_id=$1)) AND status='pending' LIMIT 1`,
      [uid,input.toUserId]);
    if (existing) throw new HttpError(409, 'A pending team request already exists between you');
    const id = randomUUID();
    await db.q('INSERT INTO team_requests (id,from_user_id,to_user_id,message,event_name) VALUES ($1,$2,$3,$4,$5)',
      [id,uid,input.toUserId,input.message,input.eventName]);
    res.status(201).json({ id,status:'pending' });
  });

  r.get('/requests', async (req, res) => {
    const uid = req.user!.id;
    const rows = await db.q(`SELECT r.id,r.from_user_id "fromUserId",r.to_user_id "toUserId",r.message,r.event_name "eventName",
      r.status,CASE WHEN r.to_user_id=$1 THEN 'incoming' ELSE 'outgoing' END direction,r.created_at "createdAt",u.name "otherName",u.handle "otherHandle",u.avatar_key "otherAvatar"
      FROM team_requests r JOIN users u ON u.id=CASE WHEN r.from_user_id=$1 THEN r.to_user_id ELSE r.from_user_id END
      WHERE r.from_user_id=$1 OR r.to_user_id=$1 ORDER BY r.created_at DESC LIMIT 100`,[uid]);
    res.json(rows);
  });

  r.post('/requests/:id/respond', async (req, res) => {
    const uid = req.user!.id;
    const action = z.object({ decision: z.enum(['accept','decline']) }).parse(req.body).decision;
    const [request] = await db.q('SELECT * FROM team_requests WHERE id=$1 AND to_user_id=$2 AND status=$3',[req.params.id,uid,'pending']);
    if (!request) throw new HttpError(404,'Pending request not found');
    const status = action === 'accept' ? 'accepted' : 'declined';
    await db.q('UPDATE team_requests SET status=$2,updated_at=now() WHERE id=$1',[request.id,status]);
    let conversationId: string | null = null;
    if (action === 'accept') {
      const [a,b] = [request.from_user_id,request.to_user_id].sort();
      const [thread] = await db.q('INSERT INTO community_conversations (id,user_a,user_b) VALUES ($1,$2,$3) ON CONFLICT (user_a,user_b) DO UPDATE SET user_a=EXCLUDED.user_a RETURNING id',[randomUUID(),a,b]);
      conversationId = thread.id;
    }
    res.json({ status,conversationId });
  });

  r.get('/chats', async (req, res) => {
    const uid = req.user!.id;
    const rows = await db.q(`SELECT c.id,
      u.id "peerId",u.name "peerName",u.handle "peerHandle",u.avatar_key "peerAvatar",
      (SELECT body FROM community_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) "lastMessage",
      (SELECT created_at FROM community_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) "lastMessageAt"
      FROM community_conversations c JOIN users u ON u.id=CASE WHEN c.user_a=$1 THEN c.user_b ELSE c.user_a END
      WHERE c.user_a=$1 OR c.user_b=$1 ORDER BY "lastMessageAt" DESC NULLS LAST`,[uid]);
    res.json(rows);
  });

  const ownConversation = async (id: string, uid: string) => {
    const [c] = await db.q('SELECT id FROM community_conversations WHERE id=$1 AND (user_a=$2 OR user_b=$2)',[id,uid]);
    if (!c) throw new HttpError(404,'Conversation not found');
    return c;
  };

  r.get('/chats/:id/messages', async (req, res) => {
    const uid = req.user!.id;
    await ownConversation(req.params.id,uid);
    const rows = await db.q(`SELECT id,sender_id "senderId",body,created_at "createdAt"
      FROM community_messages WHERE conversation_id=$1 ORDER BY created_at ASC LIMIT 200`,[req.params.id]);
    res.json(rows);
  });

  r.post('/chats/:id/messages', async (req, res) => {
    const uid = req.user!.id, input = messageSchema.parse(req.body);
    allow(uid, 40);
    const c = await ownConversation(req.params.id,uid);
    const [thread] = await db.q('SELECT user_a,user_b FROM community_conversations WHERE id=$1',[c.id]);
    const recipient = thread.user_a === uid ? thread.user_b : thread.user_a;
    const id = randomUUID();
    const [row] = await db.q('INSERT INTO community_messages (id,conversation_id,sender_id,recipient_id,body) VALUES ($1,$2,$3,$4,$5) RETURNING id,sender_id "senderId",body,created_at "createdAt"',
      [id,c.id,uid,recipient,input.body]);
    res.status(201).json(row);
  });

  return r;
}
