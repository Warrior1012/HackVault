// Talks to the Node server. The browser preview build swaps this file for backend.browser.ts.
export const isPreview = false;
const API_BASE_URL = ((import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
export class ApiError extends Error {
  constructor(message: string, public status: number, public fields: Record<string, string> = {}) { super(message); }
}
let tokenSource: () => Promise<string | null> = async () => null;
export const setTokenSource = (fn: typeof tokenSource) => { tokenSource = fn; };

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const token = await tokenSource();
  const isFile = body instanceof Blob;
  let res: Response;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 45_000);
  try {
    res = await fetch(`${API_BASE_URL}/api${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': isFile ? 'application/octet-stream' : 'application/json' } : {}) },
      body: body ? (isFile ? body : JSON.stringify(body)) : undefined,
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted) throw new ApiError('The server took too long to respond. Please retry.', 408);
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  } finally { window.clearTimeout(timeout); }
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    if (res.status === 401 && !path.startsWith('/auth')) window.dispatchEvent(new Event('hv-signed-out'));
    throw new ApiError(e.error ?? `Request failed (${res.status})`, res.status, e.fields);
  }
  return res;
}
export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  return (await send(method, path, body)).json();
}
export async function download(id: string, filename: string) {
  const url = URL.createObjectURL(await (await send('GET', `/documents/${id}/download`)).blob());
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadPath(path: string, filename: string) {
  const url = URL.createObjectURL(await (await send('GET', path)).blob());
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
