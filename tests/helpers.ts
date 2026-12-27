import type { AddressInfo } from 'node:net';
export async function start() {
  const { openDb } = await import('../server/db');
  const { createApp } = await import('../server/app');
  const db = await openDb('memory://');
  const server = createApp(db).listen(0);
  const base = `http://localhost:${(server.address() as AddressInfo).port}/api`;
  async function call(method: string, path: string, token?: string, body?: unknown) {
    const isBuf = Buffer.isBuffer(body);
    const res = await fetch(base + path, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': isBuf ? 'application/octet-stream' : 'application/json' } : {}) },
      body: body ? (isBuf ? new Uint8Array(body as Buffer) : JSON.stringify(body)) : undefined });
    const text = await res.text();
    let json: any = text; try { json = JSON.parse(text); } catch { /* file download */ }
    return { status: res.status, body: json };
  }
  return { db, call, stop: async () => { server.close(); await db.close(); } };
}
