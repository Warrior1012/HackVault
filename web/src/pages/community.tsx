import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { request } from '../backend';
import { Empty, ErrorBox, PageTitle, Spinner, useLoad } from '../ui';

type Profile = {
  id: string; name: string; email: string | null; handle: string | null; bio: string; avatarKey: string;
  skills: string[]; interests: string[]; lookingForTeam: boolean; discoverable: boolean;
};
type Teammate = Omit<Profile,'email'|'lookingForTeam'|'discoverable'>;
type TeamRequest = {
  id: string; fromUserId: string; toUserId: string; message: string; eventName: string; status: string;
  createdAt: string; direction: 'incoming' | 'outgoing'; otherName: string; otherHandle: string; otherAvatar: string;
};
type Chat = { id: string; peerId: string; peerName: string; peerHandle: string; peerAvatar: string; lastMessage: string | null; lastMessageAt: string | null };
type ChatMessage = { id: string; senderId: string; body: string; createdAt: string };

const AVATARS = ['orbit','comet','nebula','planet','rocket','spark'];
function Avatar({ kind='orbit', size='size-11' }: { kind?: string; size?: string }) {
  const symbol: Record<string,string> = { orbit:'◉',comet:'☄',nebula:'✦',planet:'◍',rocket:'↗',spark:'✧' };
  return <div className={`grid ${size} shrink-0 place-items-center rounded-2xl border border-sky-400/30 bg-sky-400/10 text-xl text-sky-200`} aria-hidden="true">{symbol[kind] ?? '◉'}</div>;
}
const split = (v: string) => v.split(/[\n,]/).map((x)=>x.trim()).filter(Boolean).slice(0,12);

export function TeamFinder() {
  const [q,setQ] = useState('');
  const [eventName,setEventName] = useState('');
  const [intro,setIntro] = useState("Hey! I saw your profile and would like to discuss teaming up for a hackathon.");
  const [sent,setSent] = useState<Record<string,string>>({});
  const [error,setError] = useState('');
  const [busy,setBusy] = useState('');
  const nav = useNavigate();
  const {data:people,error:peopleError,loading,reload} = useLoad<Teammate[]>(`/community/teammates?q=${encodeURIComponent(q)}`);
  const {data:requests,error:reqError,reload:reqReload} = useLoad<TeamRequest[]>('/community/requests');
  const respond = async (id:string,decision:'accept'|'decline') => {
    setBusy(id); setError('');
    try {
      const result = await request<{status:string;conversationId:string|null}>('POST',`/community/requests/${id}/respond`,{decision});
      await reqReload();
      if(result.conversationId) nav(`/app/chat?conversation=${result.conversationId}`);
    } catch(e:any){setError(e.message);} finally{setBusy('');}
  };
  const send = async (id:string) => {
    setBusy(id);setError('');
    try { await request('POST','/community/requests',{toUserId:id,message:intro,eventName});setSent((s)=>({...s,[id]:'Request sent'}));await reqReload(); }
    catch(e:any){setError(e.message);} finally{setBusy('');}
  };
  return (
    <>
      <PageTitle title="Team Finder" sub="Find builders who have chosen to be discoverable and are open to teaming up."/>
      {error && <div className="mb-4"><ErrorBox message={error}/></div>}
      <section className="panel mb-5 grid gap-3 p-4 md:grid-cols-[1fr_1fr]">
        <label className="text-xs text-mist">Search builders, skills or interests<input className="field mt-1" value={q} onChange={(e)=>setQ(e.target.value)} placeholder="e.g. React, AI, design, healthcare"/></label>
        <label className="text-xs text-mist">Hackathon / event (optional)<input className="field mt-1" value={eventName} onChange={(e)=>setEventName(e.target.value)} placeholder="Event name"/></label>
        <label className="text-xs text-mist md:col-span-2">Intro message<textarea className="field mt-1" rows={2} maxLength={500} value={intro} onChange={(e)=>setIntro(e.target.value)}/></label>
      </section>
      <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Builders looking for teammates</h2><span className="text-xs text-mist">{people?.length ?? 0} profiles</span></div>
      {loading?<Spinner/>:peopleError?<ErrorBox message={peopleError} retry={reload}/>:!people?.length?<Empty title="No builders found">Try another skill or ask builders to enable discoverability in Profile & Settings.</Empty>:
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{people.map(p=><article key={p.id} className="panel p-4 transition hover:-translate-y-1 hover:!border-sky-400/40">
          <div className="flex items-center gap-3"><Avatar kind={p.avatarKey}/><div className="min-w-0"><h3 className="truncate font-semibold">{p.name}</h3><p className="text-xs text-sky-300">@{p.handle || 'builder'}</p></div></div>
          <p className="mt-3 min-h-12 text-sm leading-6 text-mist">{p.bio || 'Builder profile. Add a short bio to help teammates understand what you bring.'}</p>
          <div className="mt-3"><p className="eyebrow mb-1">Skills</p><div className="flex flex-wrap gap-1.5">{p.skills.map(s=><span className="chip" key={s}>{s}</span>)}</div></div>
          <div className="mt-3"><p className="eyebrow mb-1">Interests</p><div className="flex flex-wrap gap-1.5">{p.interests.map(s=><span className="chip" key={s}>{s}</span>)}</div></div>
          <button className="btn btn-primary mt-4 w-full" disabled={!!busy||!!sent[p.id]||intro.trim().length<10} onClick={()=>void send(p.id)}>{busy===p.id?'Sending…':sent[p.id]||'Request to team up'}</button>
        </article>)}</div>}
      <section className="mt-8"><h2 className="mb-3 font-semibold">Team requests</h2>{reqError?<ErrorBox message={reqError} retry={reqReload}/>:!requests?.length?<Empty title="No team requests yet"/>:
        <div className="panel divide-y divide-line">{requests.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><p className="text-sm font-semibold">{r.otherName} <span className="text-xs text-mist">@{r.otherHandle}</span></p><p className="mt-1 text-sm text-mist">{r.message}</p><p className="mt-1 text-xs text-mist">{r.eventName||'No event selected'} · {r.status}</p></div>
          {r.status==='pending'&&<div className="flex gap-2">{r.direction==='incoming'?<><button className="btn btn-primary" disabled={busy===r.id} onClick={()=>void respond(r.id,'accept')}>Accept</button><button className="btn btn-ghost" disabled={busy===r.id} onClick={()=>void respond(r.id,'decline')}>Decline</button></>:<span className="chip">Awaiting response</span>}</div>}
          {r.status==='accepted'&&<span className="chip !text-emerald-300">Connected</span>}
        </div>)}</div>}
      </section>
    </>
  );
}

export function ChatPage() {
  const [params,setParams] = useSearchParams();
  const selected = params.get('conversation') ?? '';
  const {data:chats,error,loading,reload} = useLoad<Chat[]>('/community/chats');
  const {data:messages,error:messageError,loading:messagesLoading,reload:reloadMessages} = useLoad<ChatMessage[]>(selected? `/community/chats/${selected}/messages`:null);
  const [draft,setDraft] = useState('');
  const [busy,setBusy] = useState(false);
  const [sendError,setSendError] = useState('');
  const [poll,setPoll] = useState(0);
  useEffect(()=>{if(selected){const t=setInterval(()=>setPoll((x)=>x+1),5000);return()=>clearInterval(t);}},[selected]);
  useEffect(()=>{if(selected)void reloadMessages();},[poll,selected]);
  const send = async (e:FormEvent) => {
    e.preventDefault(); if(!draft.trim()||!selected||busy)return;
    setBusy(true);setSendError('');
    try{await request('POST',`/community/chats/${selected}/messages`,{body:draft});setDraft('');await reloadMessages();await reload();}
    catch(e:any){setSendError(e.message);}finally{setBusy(false);}
  };
  const active = chats?.find(c=>c.id===selected);
  return (
    <>
      <PageTitle title="Chats" sub="Private conversations with builders after a team request is accepted."/>
      <div className="panel grid min-h-[68vh] overflow-hidden md:grid-cols-[17rem_1fr]">
        <aside className="border-b border-line md:border-r md:border-b-0"><div className="border-b border-line p-4"><h2 className="font-semibold">Your conversations</h2></div>
          {loading?<Spinner/>:error?<ErrorBox message={error} retry={reload}/>:!chats?.length?<div className="p-4"><Empty title="No chats yet">Accept or receive a team request to start a conversation.</Empty></div>:
            <ul className="divide-y divide-line">{chats.map(c=><li key={c.id}><button className={`flex w-full items-center gap-3 p-3 text-left hover:bg-white/5 ${selected===c.id?'bg-sky-500/10':''}`} onClick={()=>setParams({conversation:c.id})}><Avatar kind={c.peerAvatar}/><span className="min-w-0"><b className="block truncate text-sm">{c.peerName}</b><span className="block truncate text-xs text-mist">{c.lastMessage||'Start a conversation'}</span></span></button></li>)}</ul>}
        </aside>
        <section className="flex min-h-[60vh] min-w-0 flex-col">
          {!selected||!active?<div className="grid flex-1 place-items-center p-6 text-center text-sm text-mist">Select a conversation to start messaging.</div>:<>
            <header className="flex items-center gap-3 border-b border-line p-4"><Avatar kind={active.peerAvatar}/><div><h2 className="font-semibold">{active.peerName}</h2><p className="text-xs text-mist">@{active.peerHandle}</p></div></header>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">{messagesLoading?<Spinner/>:messageError?<ErrorBox message={messageError} retry={reloadMessages}/>:messages?.map(m=><div key={m.id} className={`flex ${m.senderId===active.peerId?'justify-start':'justify-end'}`}><div className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm ${m.senderId===active.peerId?'border border-line bg-ink':'bg-sky-500/15'}`}><p className="whitespace-pre-wrap">{m.body}</p><p className="mt-1 text-right text-[10px] text-mist">{new Date(m.createdAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</p></div></div>)}</div>
            {sendError&&<div className="px-4"><ErrorBox message={sendError}/></div>}
            <form onSubmit={send} className="flex gap-2 border-t border-line p-3"><input className="field" value={draft} onChange={(e)=>setDraft(e.target.value)} placeholder="Write a message…" maxLength={3000}/><button className="btn btn-primary" disabled={busy||!draft.trim()}>{busy?'Sending…':'Send'}</button></form>
          </>}
        </section>
      </div>
    </>
  );
}

export function SettingsPage() {
  const {data,error,loading,reload} = useLoad<Profile>('/community/profile');
  const [form,setForm] = useState({name:'',handle:'',bio:'',avatarKey:'orbit',skills:'',interests:'',lookingForTeam:false,discoverable:false});
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  useEffect(()=>{if(data)setForm({name:data.name,handle:data.handle??'',bio:data.bio??'',avatarKey:data.avatarKey||'orbit',skills:data.skills.join(', '),interests:data.interests.join(', '),lookingForTeam:data.lookingForTeam,discoverable:data.discoverable});},[data]);
  const save = async(e:FormEvent)=>{e.preventDefault();setBusy(true);setNotice('');try{await request('PUT','/community/profile',{...form,skills:split(form.skills),interests:split(form.interests)});window.dispatchEvent(new Event('hv-profile-updated'));setNotice('Profile updated.');await reload();}catch(e:any){setNotice(e.message);}finally{setBusy(false);}};
  return (
    <>
      <PageTitle title="Profile & Settings" sub="Manage your public builder profile, privacy and teammate availability."/>
      {loading?<Spinner/>:error?<ErrorBox message={error} retry={reload}/>:<form onSubmit={save} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="panel space-y-4 p-5">
          <div className="flex items-center gap-3"><Avatar kind={form.avatarKey} size="size-16"/><div><h2 className="font-semibold">Builder profile</h2><p className="text-xs text-mist">Choose a handle and tell teammates what you can contribute.</p></div></div>
          <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm">Display name<input className="field mt-1" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required maxLength={80}/></label><label className="text-sm">Username<input className="field mt-1" value={form.handle} onChange={e=>setForm({...form,handle:e.target.value.replace(/[^a-zA-Z0-9_]/g,'')})} required minLength={3} maxLength={24}/></label></div>
          <label className="block text-sm">Bio<textarea className="field mt-1" rows={3} value={form.bio} onChange={e=>setForm({...form,bio:e.target.value})} maxLength={500} placeholder="What do you build? What kind of teammate are you?"/></label>
          <label className="block text-sm">Skills, comma separated<input className="field mt-1" value={form.skills} onChange={e=>setForm({...form,skills:e.target.value})} placeholder="React, Python, UI/UX, ML"/></label>
          <label className="block text-sm">Interests, comma separated<input className="field mt-1" value={form.interests} onChange={e=>setForm({...form,interests:e.target.value})} placeholder="HealthTech, climate, product design"/></label>
          <div><p className="mb-2 text-sm">Avatar</p><div className="flex flex-wrap gap-2">{AVATARS.map(a=><button type="button" key={a} aria-pressed={form.avatarKey===a} onClick={()=>setForm({...form,avatarKey:a})} className={`rounded-xl border p-2 ${form.avatarKey===a?'border-sky-400 bg-sky-400/10':'border-line'}`}><Avatar kind={a} size="size-9"/></button>)}</div></div>
          <button className="btn btn-primary" disabled={busy}>{busy?'Saving…':'Save profile'}</button>{notice&&<p role="status" className="text-sm text-mist">{notice}</p>}
        </section>
        <aside className="panel space-y-4 p-5"><h2 className="font-semibold">Privacy & team settings</h2>
          <label className="flex gap-3 text-sm"><input type="checkbox" checked={form.discoverable} onChange={e=>setForm({...form,discoverable:e.target.checked})}/><span><b>Show my profile in Team Finder</b><small className="mt-1 block text-xs text-mist">Only your display name, handle, bio, skills and interests are shown. Email is never public.</small></span></label>
          <label className="flex gap-3 text-sm"><input type="checkbox" checked={form.lookingForTeam} onChange={e=>setForm({...form,lookingForTeam:e.target.checked})}/><span><b>I'm looking for teammates</b><small className="mt-1 block text-xs text-mist">You can turn this off any time.</small></span></label>
          <div className="rounded-xl border border-line bg-ink p-3 text-xs leading-5 text-mist">Your profile is hidden by default. Team requests reveal no email address. Direct chat becomes available only after you accept a request.</div>
        </aside>
      </form>}
    </>
  );
}
