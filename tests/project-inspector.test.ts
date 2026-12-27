import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractProjectText } from '../server/project-inspector';
import { HttpError } from '../server/errors';

test('project inspector accepts plain text and bounds the returned source', () => {
  const source = 'Project: Campus food rescue\nProblem: surplus food is discarded before nearby shelters can collect it.';
  assert.equal(extractProjectText('brief.txt', Buffer.from(source)), source);
});

test('project inspector rejects unsupported file types', () => {
  assert.throws(() => extractProjectText('archive.exe', Buffer.from('MZ')), (error) => error instanceof HttpError && error.status === 400);
});

test('project inspector rejects invalid ZIP archives', () => {
  assert.throws(() => extractProjectText('repo.zip', Buffer.from('not a zip')), (error) => error instanceof HttpError && error.status === 400);
});

test('project inspector rejects empty and oversized uploads', () => {
  assert.throws(() => extractProjectText('brief.txt', Buffer.alloc(0)), (error) => error instanceof HttpError && error.status === 400);
  assert.throws(() => extractProjectText('brief.txt', Buffer.alloc(5 * 1024 * 1024 + 1)), (error) => error instanceof HttpError && error.status === 413);
});
