import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { download, isPreview, request } from '../backend';
import { Empty, ErrorBox, fmt, PageTitle, Spinner, useLoad } from '../ui';
import { emptyDraft, IdeaForm, toDraft, type Draft } from './form';
import { memberSchema } from '../../../shared/schemas';
import type { Idea, IdeaDetail, IdeaSummary, Version } from '../../../shared/types';

export function Vault() {
  const { data, error, loading, reload } = useLoad<IdeaSummary[]>('/ideas');
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const create = async (idea: Idea) => {
    setBusy(true); setSaveError('');
    try { const d = await request<IdeaDetail>('POST', '/ideas', { idea }); nav(`/app/vault/${d.id}`); }
    catch (e: any) { setSaveError(e.message); setBusy(false); }
  };
  const shown = (data ?? []).filter((i) => i.title.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageTitle title="Idea Vault" sub="Private to your account. Nothing here is searchable by others unless you publish it."
        actions={<button className="btn btn-primary" onClick={() => setCreating(!creating)}>{creating ? 'Close form' : 'New idea'}</button>} />
      {creating && <div className="mb-5 space-y-3">{saveError && <ErrorBox message={saveError} />}<IdeaForm draft={draft} onChange={setDraft} onSubmit={create} busy={busy} submitLabel={busy ? 'Saving…' : 'Save idea'} /></div>}
      {loading ? <Spinner /> : error ? <ErrorBox message={error} retry={reload} /> : data!.length === 0 ? <Empty title="Your vault is empty">Save an idea from an originality report, or create one here.</Empty> : <>
        <input className="field mb-3" type="search" aria-label="Search your ideas" placeholder="Search your ideas" value={q} onChange={(e) => setQ(e.target.value)} />
        {shown.length === 0 && <Empty title="No idea has that title" />}
        <div className="grid gap-3 sm:grid-cols-2">{shown.map((i) => (
          <Link key={i.id} to={`/app/vault/${i.id}`} className="glass rise p-5 hover:!border-violet/70">
            <div className="flex flex-wrap gap-2"><span className="chip">{i.domain}</span><span className="chip">{i.published ? 'Published' : 'Private'}</span></div>
            <h3 className="mt-2 text-lg">{i.title}</h3>
            <p className="mt-1 text-xs text-mist">{i.versions} version{i.versions === 1 ? '' : 's'} · {i.documents} file{i.documents === 1 ? '' : 's'} · updated {fmt(i.updatedAt)}</p>
          </Link>
        ))}</div>
      </>}
    </>
  );
}

const FIELDS: [keyof Idea, string][] = [['title', 'Title'], ['domain', 'Domain'], ['problem', 'Problem'], ['audience', 'Audience'], ['solution', 'Solution'], ['features', 'Features'], ['tech', 'Technology']];
const show = (v: Idea[keyof Idea]) => (Array.isArray(v) ? v.join('\n') : v);

function Compare({ versions }: { versions: Version[] }) {
  const [a, setA] = useState(versions[1].version);
  const [b, setB] = useState(versions[0].version);
  const va = versions.find((v) => v.version === a)!, vb = versions.find((v) => v.version === b)!;
  const pick = (value: number, set: (n: number) => void, label: string) => (
    <label className="text-xs text-mist">{label}<select className="field mt-1" value={value} onChange={(e) => set(Number(e.target.value))}>{versions.map((v) => <option key={v.id} value={v.version}>Version {v.version}</option>)}</select></label>
  );
  const changed = FIELDS.filter(([k]) => show(va.content[k]) !== show(vb.content[k]));
  return (
    <section className="glass p-5">
      <h2 className="text-lg">Compare versions</h2>
      <div className="mt-2 grid grid-cols-2 gap-3">{pick(a, setA, 'From')}{pick(b, setB, 'To')}</div>
      {changed.length === 0 ? <p className="mt-3 text-sm text-mist">These versions have the same content.</p> : changed.map(([k, label]) => (
        <div key={k} className="mt-4"><h3 className="text-sm">{label}</h3>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <pre className="rounded-lg border border-close/30 bg-close/10 p-3 font-sans text-sm whitespace-pre-wrap">{show(va.content[k])}</pre>
            <pre className="rounded-lg border border-distant/30 bg-distant/10 p-3 font-sans text-sm whitespace-pre-wrap">{show(vb.content[k])}</pre>
          </div></div>
      ))}
    </section>
  );
}

export function IdeaPage() {
  const { id } = useParams();
  const { data: idea, error, loading, reload, setData } = useLoad<IdeaDetail>(`/ideas/${id}`);
  const [tab, setTab] = useState('History');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [note, setNote] = useState('');
  const [member, setMember] = useState({ name: '', email: '', role: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [verdicts, setVerdicts] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nav = useNavigate();
  if (loading) return <Spinner />;
  if (!idea) return <ErrorBox message={error!} retry={reload} />;
  const latest = idea.versions[0];
  const act = async (fn: () => Promise<void>) => { setBusy(true); setMsg(''); try { await fn(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const update = (method: string, path: string, body?: unknown) => act(async () => setData(await request<IdeaDetail>(method, path, body)));
  const addMember = (e: FormEvent) => {
    e.preventDefault();
    const r = memberSchema.safeParse(member);
    if (!r.success) return setMsg(r.error.issues[0].message);
    void act(async () => { setData(await request('POST', `/ideas/${id}/members`, r.data)); setMember({ name: '', email: '', role: '' }); });
  };
  const verify = (docId: string, file?: File) => act(async () => {
    const r = await request<{ match: boolean; actual: string }>('POST', `/documents/${docId}/verify`, file);
    setVerdicts((v) => ({ ...v, [docId]: file
      ? r.match ? `✓ ${file.name} is identical to the uploaded file` : `✗ ${file.name} differs. Its hash is ${r.actual}`
      : r.match ? '✓ Stored copy matches its recorded hash' : '✗ Stored copy no longer matches its recorded hash' }));
  });
  return (
    <>
      <Link className="text-sm text-mist underline" to="/app/vault">← Back to vault</Link>
      <div className="mt-3"><PageTitle title={idea.title} sub={`Created ${fmt(idea.createdAt)} · updated ${fmt(idea.updatedAt)}`} actions={
        <button className="btn btn-ghost" disabled={busy} onClick={() => act(async () => { const r = await request<{ id: string }>('POST', '/checks', latest.content); nav(`/app/report/${r.id}`); })}>Check originality</button>} /></div>
      <div role="tablist" className="mb-4 flex flex-wrap gap-2">{['History', 'Edit', 'Team', 'Documents', 'Sharing'].map((t) => (
        <button key={t} role="tab" aria-selected={tab === t} className={`btn btn-ghost ${tab === t ? '!border-violet !bg-violet/20' : ''}`}
          onClick={() => { setTab(t); setMsg(''); if (t === 'Edit') setDraft(toDraft(latest.content)); }}>{t}</button>
      ))}</div>
      {msg && <div className="mb-3"><ErrorBox message={msg} /></div>}

      {tab === 'History' && <div className="space-y-4">
        <section className="glass p-5"><h2 className="mb-3 text-lg">Version history</h2>
          <ol className="space-y-2">{idea.versions.map((v) => (
            <li key={v.id}><details className="rounded-lg bg-white/5 p-3">
              <summary className="cursor-pointer text-sm"><b>Version {v.version}</b> · {fmt(v.createdAt)} · {v.note}</summary>
              <dl className="mt-3 space-y-2">{FIELDS.map(([k, l]) => <div key={k}><dt className="text-xs text-mist">{l}</dt><dd className="text-sm whitespace-pre-wrap">{show(v.content[k])}</dd></div>)}</dl>
              <p className="mt-2 text-xs break-all text-mist">Content SHA-256: {v.contentHash}</p>
            </details></li>
          ))}</ol>
        </section>
        {idea.versions.length > 1 ? <Compare key={latest.id} versions={idea.versions} /> : <p className="text-sm text-mist">Save a second version from the Edit tab to compare.</p>}
      </div>}

      {tab === 'Edit' && draft && <>
        <label className="mb-3 block text-sm">What changed?<input className="field mt-1" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note for the history" /></label>
        <IdeaForm draft={draft} onChange={setDraft} busy={busy} submitLabel="Save as new version"
          onSubmit={(content) => act(async () => { setData(await request('POST', `/ideas/${id}/versions`, { idea: content, note })); setNote(''); setTab('History'); })} />
      </>}

      {tab === 'Team' && <section className="glass space-y-4 p-5">
        <p className="text-sm text-mist">A record of who worked on the idea. Listing someone does not give them access to your vault.</p>
        <form className="grid gap-2 sm:grid-cols-4" onSubmit={addMember} noValidate>
          {(['name', 'email', 'role'] as const).map((k) => <input key={k} className="field" aria-label={k} placeholder={k === 'email' ? 'Email (optional)' : k[0].toUpperCase() + k.slice(1)} value={member[k]} onChange={(e) => setMember({ ...member, [k]: e.target.value })} />)}
          <button className="btn btn-primary" disabled={busy}>Add member</button>
        </form>
        {idea.members.length === 0 ? <p className="text-sm text-mist">No team members yet.</p> : <ul className="divide-y divide-line">{idea.members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span>{m.name} <span className="text-mist">{[m.role, m.email].filter(Boolean).join(' · ')}</span></span>
            <button className="btn btn-danger" disabled={busy} onClick={() => update('DELETE', `/ideas/${id}/members/${m.id}`)}>Remove</button></li>
        ))}</ul>}
      </section>}

      {tab === 'Documents' && <section className="glass space-y-4 p-5">
        <label className="block text-sm">Upload a document (up to 5 MB{isPreview ? '; 1 MB in this preview' : ''})
          <input className="field mt-1" type="file" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void update('POST', `/ideas/${id}/documents?filename=${encodeURIComponent(f.name)}`, f); }} /></label>
        <p className="text-xs text-mist">A matching hash shows a file is unchanged since upload. It does not prove who created it, and the timestamp comes from this server, not an independent authority.</p>
        {idea.documents.length === 0 ? <p className="text-sm text-mist">No documents yet.</p> : <ul className="space-y-3">{idea.documents.map((d) => (
          <li key={d.id} className="rounded-xl bg-white/5 p-4">
            <p className="text-sm font-semibold break-all">{d.filename}</p>
            <p className="text-xs text-mist">{(d.size / 1024).toFixed(1)} KB · {fmt(d.createdAt)}</p>
            <p className="mt-1 font-mono text-xs break-all text-mist">SHA-256 {d.sha256}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-ghost" disabled={busy} onClick={() => verify(d.id)}>Verify stored copy</button>
              <label className="btn btn-ghost">Compare a local file<input type="file" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void verify(d.id, f); }} /></label>
              {!isPreview && <button className="btn btn-ghost" onClick={() => act(() => download(d.id, d.filename))}>Download</button>}
              <button className="btn btn-danger" disabled={busy} onClick={() => update('DELETE', `/documents/${d.id}`)}>Delete</button>
            </div>
            {verdicts[d.id] && <p role="status" className="mt-2 text-sm break-all">{verdicts[d.id]}</p>}
          </li>
        ))}</ul>}
      </section>}

      {tab === 'Sharing' && <section className="glass space-y-4 p-5">
        {idea.publishedSlug ? <>
          <p className="text-sm">Published with your consent on {fmt(idea.consentAt!)}. It appears in the public archive as an unverified submission.</p>
          <div className="flex flex-wrap gap-2"><Link className="btn btn-ghost" to={`/app/archive/${idea.publishedSlug}`}>View public page</Link>
            <button className="btn btn-danger" disabled={busy} onClick={() => update('DELETE', `/ideas/${id}/publish`)}>Unpublish</button></div>
          <p className="text-xs text-mist">Later versions are not published automatically. Unpublish and publish again to update.</p>
        </> : <>
          <p className="text-sm">This idea is private. Publishing adds the latest version's title, problem, audience, solution, features, stack and your display name to the public index. Team list and files stay private.</p>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />I want version {latest.version} to be publicly searchable.</label>
          <button className="btn btn-primary" disabled={!consent || busy} onClick={() => update('POST', `/ideas/${id}/publish`, { consent: true })}>Publish to the index</button>
        </>}
        <div className="border-t border-line pt-4">
          {confirmDelete ? <div className="flex flex-wrap items-center gap-2 text-sm"><span>Delete this idea, its history and files? This cannot be undone.</span>
            <button className="btn btn-danger" disabled={busy} onClick={() => act(async () => { await request('DELETE', `/ideas/${id}`); nav('/app/vault'); })}>Delete permanently</button>
            <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>Keep it</button></div>
            : <button className="btn btn-danger" onClick={() => setConfirmDelete(true)}>Delete idea</button>}
        </div>
      </section>}
    </>
  );
}
