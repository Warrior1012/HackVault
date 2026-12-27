import { z } from 'zod';
import { DOMAINS } from './types';

const text = (label: string, min: number, max: number) =>
  z.string().trim().min(min, `${label} needs at least ${min} characters`).max(max, `${label} is limited to ${max} characters`);
const list = (label: string, min: number) =>
  z.array(z.string().trim().min(1).max(160)).min(min, `Add at least ${min} ${label}`).max(20, `Use at most 20 ${label}`);

export const ideaSchema = z.object({
  title: text('Project title', 3, 120),
  problem: text('Problem statement', 30, 2000),
  audience: text('Target audience', 3, 300),
  solution: text('Proposed solution', 30, 3000),
  features: list('core features', 2),
  tech: list('technologies', 1),
  domain: z.enum(DOMAINS, { message: 'Choose a domain' }),
});
export const memberSchema = z.object({
  name: text('Name', 2, 80),
  email: z.union([z.literal(''), z.email('Enter a valid email')]),
  role: z.string().trim().max(60),
});
export const credentialsSchema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(8, 'Password needs at least 8 characters').max(128),
  name: z.string().trim().max(80).optional(),
});
