import { useState, type FormEvent, type ReactNode } from 'react';
import { ideaSchema } from '../../../shared/schemas';
import { DOMAINS, type Idea } from '../../../shared/types';

export type Draft = { title: string; problem: string; audience: string; solution: string; features: string; tech: string; domain: string };
export const emptyDraft: Draft = { title: '', problem: '', audience: '', solution: '', features: '', tech: '', domain: '' };
export const toDraft = (i: Idea): Draft => ({ ...i, features: i.features.join('\n'), tech: i.tech.join(', ') });
const split = (s: string, re: RegExp) => s.split(re).map((x) => x.trim()).filter(Boolean);

export function IdeaForm({ draft, onChange, onSubmit, busy, submitLabel, children }: {
  draft: Draft; onChange(d: Draft): void; onSubmit(i: Idea): void; busy: boolean; submitLabel: string; children?: ReactNode;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = ideaSchema.safeParse({ ...draft, features: split(draft.features, /\n/), tech: split(draft.tech, /[,\n]/) });
    if (!r.success) {
      const next: Record<string, string> = {};
      for (const i of r.error.issues) next[String(i.path[0])] ??= i.message;
      setErrors(next);
      document.getElementById(`f-${Object.keys(next)[0]}`)?.focus();
      return;
    }
    setErrors({}); onSubmit(r.data);
  };
  const field = (key: keyof Draft, label: string, el: 'input' | 'textarea', placeholder: string, rows = 3) => {
    const El = el;
    return (
      <label className="block text-sm font-medium">{label}
        <El id={`f-${key}`} className="field mt-1 font-normal" placeholder={placeholder} value={draft[key]} rows={el === 'textarea' ? rows : undefined}
          aria-invalid={!!errors[key]} onChange={(e) => onChange({ ...draft, [key]: e.target.value })} />
        {errors[key] && <span className="mt-1 block text-xs text-rose-300">{errors[key]}</span>}
      </label>
    );
  };
  return (
    <form onSubmit={submit} noValidate className="glass space-y-4 p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {field('title', 'Project title', 'input', 'A short name')}
        <label className="block text-sm font-medium">Domain
          <select id="f-domain" className="field mt-1" value={draft.domain} onChange={(e) => onChange({ ...draft, domain: e.target.value })}>
            <option value="">Choose a domain</option>{DOMAINS.map((d) => <option key={d}>{d}</option>)}
          </select>
          {errors.domain && <span className="mt-1 block text-xs text-rose-300">{errors.domain}</span>}
        </label>
      </div>
      {field('problem', 'Problem statement', 'textarea', 'Who struggles with what, and why it matters (30+ characters)')}
      {field('audience', 'Target audience', 'input', 'For example: small dairy farmers')}
      {field('solution', 'Proposed solution', 'textarea', 'How your project solves it (30+ characters)', 4)}
      <div className="grid gap-4 sm:grid-cols-2">
        {field('features', 'Core features, one per line', 'textarea', 'At least two', 5)}
        {field('tech', 'Technology stack, comma separated', 'textarea', 'React, Node.js, PostgreSQL', 5)}
      </div>
      <div className="flex flex-wrap items-center gap-3"><button className="btn btn-primary" disabled={busy}>{submitLabel}</button>{children}</div>
    </form>
  );
}
