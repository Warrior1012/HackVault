import { inflateRawSync } from 'node:zlib';
import { HttpError } from './errors';

const MAX_UPLOAD = 5 * 1024 * 1024;
const MAX_TEXT = 50_000;
const MAX_EXPANDED = 2 * 1024 * 1024;
const TEXT_EXT = /\.(txt|md|mdx|json|ts|tsx|js|jsx|py|html|css|scss|yaml|yml|toml|sql|xml|csv|env\.example)$/i;
const SKIP = /(^|\/)(node_modules|\.git|dist|build|coverage|vendor|\.next)(\/|$)|(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i;

function zipText(bytes: Buffer): string {
  let eocd = -1;
  for (let i = Math.max(0, bytes.length - 65_557); i <= bytes.length - 22; i++) {
    if (bytes.readUInt32LE(i) === 0x06054b50) eocd = i;
  }
  if (eocd < 0) throw new HttpError(400, 'This ZIP archive is invalid or incomplete');
  const count = bytes.readUInt16LE(eocd + 10);
  const cdOffset = bytes.readUInt32LE(eocd + 16);
  let at = cdOffset, expanded = 0, files = 0;
  const chunks: string[] = [];
  for (let n = 0; n < count && n < 300 && at + 46 <= bytes.length; n++) {
    if (bytes.readUInt32LE(at) !== 0x02014b50) break;
    const method = bytes.readUInt16LE(at + 10);
    const compressed = bytes.readUInt32LE(at + 20);
    const uncompressed = bytes.readUInt32LE(at + 24);
    const nameLen = bytes.readUInt16LE(at + 28), extraLen = bytes.readUInt16LE(at + 30), commentLen = bytes.readUInt16LE(at + 32);
    const localOffset = bytes.readUInt32LE(at + 42);
    const name = bytes.subarray(at + 46, at + 46 + nameLen).toString('utf8').replace(/\\/g, '/');
    at += 46 + nameLen + extraLen + commentLen;
    if (!name || name.endsWith('/') || name.startsWith('/') || name.split('/').includes('..') || SKIP.test(name) || !TEXT_EXT.test(name)) continue;
    if (uncompressed > 512 * 1024 || compressed > MAX_UPLOAD || (compressed > 0 && uncompressed / compressed > 100)) continue;
    if (localOffset + 30 > bytes.length || bytes.readUInt32LE(localOffset) !== 0x04034b50) continue;
    const localName = bytes.readUInt16LE(localOffset + 26), localExtra = bytes.readUInt16LE(localOffset + 28);
    const dataAt = localOffset + 30 + localName + localExtra;
    if (dataAt + compressed > bytes.length) continue;
    const packed = bytes.subarray(dataAt, dataAt + compressed);
    let raw: Buffer;
    try {
      if (method === 0) raw = Buffer.from(packed);
      else if (method === 8) raw = inflateRawSync(packed, { maxOutputLength: 512 * 1024 });
      else continue;
    } catch { continue; }
    if (raw.length !== uncompressed) continue;
    expanded += raw.length;
    if (expanded > MAX_EXPANDED) break;
    const text = raw.toString('utf8');
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) continue;
    chunks.push(`\n\n--- FILE: ${name} ---\n${text}`);
    if (++files >= 40) break;
  }
  if (!chunks.length) throw new HttpError(400, 'No readable source files found. Include README, TXT, Markdown or source-code files.');
  return chunks.join('').slice(0, MAX_TEXT);
}

export function extractProjectText(filename: string, bytes: Buffer): string {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new HttpError(400, 'The upload is empty');
  if (bytes.length > MAX_UPLOAD) throw new HttpError(413, 'Upload limit is 5 MB');
  if (/\.zip$/i.test(filename)) return zipText(bytes);
  if (!/\.(txt|md|mdx)$/i.test(filename)) throw new HttpError(400, 'Upload a .zip, .txt, .md or .mdx file');
  const text = bytes.toString('utf8');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) throw new HttpError(400, 'This file does not appear to be plain text');
  return text.slice(0, MAX_TEXT);
}
