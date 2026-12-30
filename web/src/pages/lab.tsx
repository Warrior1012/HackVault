import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { request } from '../backend';
import { BixuAvatar, ErrorBox, PageTitle, Spinner, useLoad } from '../ui';
import { emptyDraft, IdeaForm, type Draft } from './form';
import { BixuPresentationStudio } from '../bixu-presentation';
import type { Idea, Report } from '../../../shared/types';

type Source = { title: string; reason: string };
type ChatMessage = { role: 'user' | 'assistant'; content: string; takeaways?: string[]; sources?: Source[]; followUps?: string[]; mode?: string; model?: string; task?: string; language?: 'english' | 'hinglish' | 'hindi'; notice?: string };
type ThreadMessage = { id: string; role: 'user' | 'assistant'; content: string; sources: Source[]; createdAt: string };
type Memory = { id: string; title: string; summary: string; createdAt: string };
type Extracted = {
  title: string; problem: string; audience: string; solution: string; features: string[]; tech: string[]; domain: string;
  verifiedFields: string[]; missingFields: string[]; mode: string; notice: string;
};
type SpeechRecognitionApi = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  onstart: (() => void) | null; onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};

const START: ChatMessage = {
  role: 'assistant',
  content: "Hey, I'm Bixu. I can help shape an idea, plan an MVP, build a hackathon PPT, prepare your pitch, or practise judge questions. I'll separate indexed evidence from general advice and won't invent winners or event facts.",
  takeaways: ['Ask for an 8-slide PPT structure', 'Generate idea directions for a theme', 'Plan a realistic 24-hour MVP', 'Run a mock judge Q&A'],
};

export function IdeaLab() {
  const [tab, setTab] = useState<'chat' | 'intake' | 'memory' | 'studio'>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([START]);
  const [threadId, setThreadId] = useState<string | undefined>(() => { try { return localStorage.getItem('hv-bixu-thread') || undefined; } catch { return undefined; } });
  const history = useLoad<ThreadMessage[]>(threadId ? `/bixu/threads/${threadId}/messages` : null);
  const { data: memories, error: memoryError, reload: reloadMemories } = useLoad<Memory[]>('/bixu/memory');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceLanguage, setVoiceLanguage] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionApi | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const restoreExistingThread = useRef(!!threadId);
  const navigate = useNavigate();

  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState('');
  const [extracted, setExtracted] = useState<Extracted | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [memoryTitle, setMemoryTitle] = useState('');
  const [memorySummary, setMemorySummary] = useState('');
  const [memorySaved, setMemorySaved] = useState('');

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, busy]);
  useEffect(() => () => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    try { recognition?.abort(); } catch { /* browser may already have stopped */ }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);
  useEffect(() => { if (threadId) { try { localStorage.setItem('hv-bixu-thread', threadId); } catch { /* storage blocked */ } } }, [threadId]);
  useEffect(() => { if (restoreExistingThread.current && history.data?.length) { setMessages([START, ...history.data.map((m) => ({ role: m.role, content: m.content, sources: m.sources }))]); restoreExistingThread.current = false; } }, [history.data]);
  useEffect(() => { if (restoreExistingThread.current && history.error) { restoreExistingThread.current = false; setThreadId(undefined); try { localStorage.removeItem('hv-bixu-thread'); } catch { /* storage blocked */ } } }, [history.error]);

  const send = async (value = text) => {
    const message = value.trim();
    if (!message || busy) return;
    setText(''); setError('');
    setMessages((old) => [...old, { role: 'user', content: message }]);
    setBusy(true);
    try {
      const reply = await request<{ threadId: string; answer: string; takeaways: string[]; sources: Source[]; followUps: string[]; mode: string; model: string; task: string; language: 'english' | 'hinglish' | 'hindi'; notice?: string }>(
        'POST', '/bixu/chat', { threadId, message });
      setThreadId(reply.threadId);
      setMessages((old) => [...old, { role: 'assistant', content: reply.answer, takeaways: reply.takeaways, sources: reply.sources, followUps: reply.followUps, mode: reply.mode, model: reply.model, task: reply.task, language: reply.language, notice: reply.notice }]);
      if (autoSpeak) speak([reply.answer, ...(reply.takeaways ?? [])].join('. '), reply.language === 'hindi' ? 'hi-IN' : 'en-IN');
    } catch (e: any) {
      setError(e.message);
      setMessages((old) => [...old, { role: 'assistant', content: 'I could not complete that reply. Your message was not used to update any model weights. Please retry.' }]);
    } finally { setBusy(false); }
  };

  const newChat = async () => {
    if (threadId) await request('DELETE', `/bixu/threads/${threadId}`).catch(() => undefined);
    setThreadId(undefined); try { localStorage.removeItem('hv-bixu-thread'); } catch { /* storage blocked */ } setMessages([START]); setError('');
  };

  function listen() {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* already stopped */ }
      return;
    }
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionApi; webkitSpeechRecognition?: new () => SpeechRecognitionApi };
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition) {
      setError('Voice input is unavailable in this browser. Try a current Chrome or Edge browser, or type your message.');
      return;
    }
    const recognition = new Recognition();
    recognitionRef.current = recognition;
    recognition.lang = voiceLanguage;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;
    recognition.onstart = () => { setError(''); setListening(true); };
    recognition.onresult = (event: any) => {
      const finalParts: string[] = [];
      let interim = '';
      for (let i = event.resultIndex ?? 0; i < (event.results?.length ?? 0); i++) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript?.trim();
        if (!transcript) continue;
        if (result.isFinal) finalParts.push(transcript);
        else interim += transcript + ' ';
      }
      if (finalParts.length) setText((old) => [old, finalParts.join(' ')].filter(Boolean).join(' ').trim());
      setInterimTranscript(interim.trim());
    };
    recognition.onerror = (event: any) => {
      const code = String(event?.error ?? 'unknown');
      const message = code === 'not-allowed' || code === 'service-not-allowed'
        ? 'Microphone permission was blocked. Allow microphone access for this site and try again.'
        : code === 'no-speech' ? 'No speech was detected. Try speaking a little closer to the microphone.'
        : code === 'audio-capture' ? 'No microphone was found. Check your input device or type instead.'
        : 'Voice input stopped unexpectedly. You can retry or type your message.';
      setError(message);
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      setListening(false);
      setInterimTranscript('');
    };
    try { recognition.start(); setListening(true); }
    catch {
      recognitionRef.current = null;
      setListening(false);
      setError('The microphone could not start. Check browser permission and try again.');
    }
  }

  function stopSpeaking() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  function speak(value: string, preferredLanguage: 'en-IN' | 'hi-IN' = voiceLanguage) {
    if (!('speechSynthesis' in window)) { setError('Speech playback is not supported in this browser.'); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = preferredLanguage;
    utterance.rate = 0.98;
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find((voice) => voice.lang.toLowerCase() === preferredLanguage.toLowerCase())
      ?? voices.find((voice) => voice.lang.toLowerCase().startsWith(preferredLanguage.slice(0, 2)));
    if (preferred) utterance.voice = preferred;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = (event) => {
      setSpeaking(false);
      if (event.error !== 'canceled' && event.error !== 'interrupted') setError('Voice playback failed. Check your system speech settings.');
    };
    window.speechSynthesis.speak(utterance);
  }

  const inspect = async (file?: File) => {
    if (!file) return;
    setFileBusy(true); setFileError(''); setExtracted(null);
    try {
      const result = await request<Extracted>('POST', `/bixu/inspect?filename=${encodeURIComponent(file.name)}`, file);
      setExtracted(result);
      setDraft({
        title: result.title, problem: result.problem, audience: result.audience, solution: result.solution,
        features: result.features.join('\n'), tech: result.tech.join(', '), domain: result.domain,
      });
      setMemoryTitle(result.title || file.name.replace(/\.[^.]+$/, ''));
      setMemorySummary([result.title, result.problem, result.solution, result.audience, result.features.join('; ')].filter(Boolean).join('\n').slice(0, 2000));
    } catch (e: any) { setFileError(e.message); }
    finally { setFileBusy(false); }
  };

  const analyze = async (idea: Idea) => {
    setBusy(true); setFileError('');
    try { const report = await request<Report>('POST', '/checks', idea); navigate(`/app/report/${report.id}`); }
    catch (e: any) { setFileError(e.message); setBusy(false); }
  };

  const saveMemory = async (e: FormEvent) => {
    e.preventDefault(); setMemorySaved('');
    try {
      await request('POST', '/bixu/memory', { consent: true, title: memoryTitle, summary: memorySummary });
      await reloadMemories();
      setMemorySaved('Saved. Bixu can retrieve this short summary in future chats. This does not train or fine-tune a model.');
    } catch (e: any) { setMemorySaved(e.message); }
  };

  return (
    <>
      <PageTitle title="AI Idea Lab"
        sub={<span className="inline-flex items-center gap-2"><BixuAvatar small />Meet Bixu: your hackathon, ideation, pitch and product-building companion.</span>}
        actions={<span className="chip !border-sky-400/40 !text-sky-300">BIXU · {busy ? 'WORKING' : 'READY'}</span>} />
      <div className="mb-5 flex flex-wrap gap-2 border-b border-line pb-3" role="tablist" aria-label="Bixu workspace">
        {([['chat','Bixu Chat'],['intake','Project Intake'],['memory','Learning Memory'],['studio','Presentation Studio']] as const).map(([key,label]) =>
          <button key={key} role="tab" aria-selected={tab===key} onClick={()=>setTab(key)}
            className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${tab===key?'border-sky-400/40 bg-sky-500/15 text-white':'border-transparent text-mist hover:bg-white/5'}`}>{label}</button>)}
      </div>

      {tab === 'chat' && <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="panel flex min-h-[68vh] min-w-0 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-line p-4">
            <div className="flex items-center gap-3"><BixuAvatar small/><div><h2 className="font-semibold">Bixu</h2><p className="text-xs text-mist">Hackathon intelligence · text + voice</p></div></div>
            <button className="btn btn-ghost" onClick={newChat}>New chat</button>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
            {messages.map((m,i) => <div key={i} className={`flex gap-3 ${m.role==='user'?'justify-end':''}`}>
              {m.role==='assistant' && <BixuAvatar small/>}
              <article className={`max-w-[88%] min-w-0 rounded-2xl p-4 ${m.role==='user'?'bg-sky-500/15 text-snow':'border border-line bg-ink/70'}`}>
                <p className="whitespace-pre-wrap text-sm leading-7">{m.content}</p>
                {!!m.takeaways?.length && <ul className="mt-3 space-y-2 border-t border-line pt-3 text-sm">{m.takeaways.map((x,j)=><li key={j} className="flex gap-2"><span className="text-sky-300">•</span><span>{x}</span></li>)}</ul>}
                {m.notice && <p className="mt-3 border-t border-line pt-3 text-xs text-amber-200">{m.notice}</p>}
                {!!m.sources?.length && <div className="mt-3 border-t border-line pt-3"><p className="eyebrow mb-2">Retrieved project context</p>{m.sources.map((s)=><div key={s.title} className="mb-2 text-xs"><b>{s.title}</b><p className="mt-0.5 text-mist">{s.reason}</p></div>)}</div>}
                {m.role==='assistant' && <div className="mt-3 flex flex-wrap items-center gap-2"><button className="text-xs text-sky-300 hover:underline" onClick={()=>speak([m.content,...(m.takeaways??[])].join('. '), m.language === 'hindi' ? 'hi-IN' : m.language ? 'en-IN' : voiceLanguage)}>Read aloud</button><span className="text-[10px] text-mist">{m.task ? m.task.replace(/_/g, ' ') + ' · ' : ''}{m.mode==='gemini' ? `Gemini · ${m.model ?? 'backup model'}` : m.mode==='groq' ? `Groq · ${m.model ?? 'backup model'}` : m.mode==='openrouter' ? `OpenRouter · ${m.model ?? 'backup model'}` : m.mode==='nvidia' ? `NVIDIA demo · ${m.model ?? 'Nemotron'}` : m.mode==='rules' ? 'Rules fallback' : 'Saved reply'}</span></div>}
                {!!m.followUps?.length && <div className="mt-3 flex flex-wrap gap-2">{m.followUps.map((x)=><button key={x} className="chip cursor-pointer hover:border-sky-400/50" onClick={()=>send(x)}>{x}</button>)}</div>}
              </article>
              {m.role==='user' && <div className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-700 text-xs font-bold">YOU</div>}
            </div>)}
            {busy && <div className="flex items-center gap-3 text-sm text-mist"><BixuAvatar small/><Spinner label="Bixu is thinking…" /></div>}
            <div ref={bottom}/>
          </div>
          {error && <div className="px-4"><ErrorBox message={error}/></div>}
          <form className="border-t border-line p-3 sm:p-4" onSubmit={(e)=>{e.preventDefault();void send();}}>
            <div className="mb-3 flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2 text-mist">Voice language
                <select className="field !w-auto !py-2" value={voiceLanguage} onChange={(e)=>setVoiceLanguage(e.target.value as 'en-IN' | 'hi-IN')} aria-label="Voice language">
                  <option value="en-IN">English (India) / Hinglish</option><option value="hi-IN">Hindi (India)</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-mist"><input type="checkbox" checked={autoSpeak} onChange={(e)=>setAutoSpeak(e.target.checked)}/> Auto-read Bixu replies</label>
              <button type="button" className="text-sky-300 hover:underline disabled:opacity-40" onClick={stopSpeaking} disabled={!speaking}>Stop voice</button>
            </div>
            <div className="flex items-end gap-2">
              <textarea className="field max-h-36 min-h-12 resize-y" rows={2} placeholder="Ask Bixu about ideas, PPTs, pitches, tech or judging…" value={text} onChange={(e)=>setText(e.target.value)} />
              <button type="button" className={`btn btn-ghost !px-3 ${listening?'!border-rose-400 !text-rose-300':''}`} onClick={listen} aria-label={listening ? 'Stop voice input' : 'Speak to Bixu'} aria-pressed={listening}>{listening?'Stop mic':'Mic'}</button>
              <button className="btn btn-primary" disabled={busy||!text.trim()}>Send</button>
            </div>
            {interimTranscript && <p className="mt-2 text-xs text-sky-300" role="status">Listening: {interimTranscript}</p>}
            <p className="mt-2 text-xs text-sky-300">No fixed commands needed. Type naturally in English, Hindi or Hinglish (Roman Hindi); Bixu will infer what you mean.</p>
            <p className="mt-2 text-[10px] text-mist">Voice input and playback use your browser and device speech services. Speech recognition may be processed by your browser provider; avoid dictating passwords or sensitive information. Chat messages expire after 24 hours.</p>
          </form>
        </div>
        <aside className="space-y-3">
          <div className="panel p-4"><div className="flex items-center gap-3"><BixuAvatar/><div><p className="font-semibold">Bixu</p><p className="text-xs text-mist">Your build partner</p></div></div><p className="mt-3 text-xs leading-6 text-mist">Practical answers for hackathons, ideathons and productathons. Chat naturally in English, Hindi or Hinglish; no command syntax to memorise.</p></div>
          <div className="panel p-4"><h3 className="mb-3 text-sm font-semibold">Try asking</h3><div className="space-y-2">{['Give me 5 ideas for a climate hackathon','Make an 8-slide PPT outline for my project','What questions will judges ask?','Plan a 24-hour MVP with priorities','Help me write a 60-second pitch'].map((x)=><button key={x} className="block w-full rounded-lg border border-line p-2.5 text-left text-xs text-mist hover:border-sky-400/40 hover:text-white" onClick={()=>send(x)}>{x}</button>)}</div></div>
          <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-xs leading-5 text-mist"><b className="text-amber-200">Evidence matters.</b><p className="mt-1">Indexed demo projects are labelled fictional. Bixu cannot verify a live event or guarantee an idea will win.</p></div>
        </aside>
      </section>}

      {tab === 'intake' && <section className="space-y-4">
        <div className="panel p-5 sm:p-6"><div className="flex items-center gap-3"><BixuAvatar small/><div><h2 className="font-semibold">Let Bixu inspect your project</h2><p className="text-xs text-mist">Upload a ZIP repository or a TXT/Markdown idea brief.</p></div></div>
          <label className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-sky-400/40 bg-sky-400/5 p-8 text-center hover:bg-sky-400/10">
            <span className="text-2xl text-sky-300">↑</span><b className="mt-2 text-sm">Choose ZIP, TXT or Markdown</b><span className="mt-1 text-xs text-mist">Max 5 MB · source files only · nothing is executed</span>
            <input className="sr-only" type="file" accept=".zip,.txt,.md,.mdx" onChange={(e)=>void inspect(e.target.files?.[0])}/>
          </label>
          {fileBusy && <Spinner label="Reading source files and checking evidence…" />}
          {fileError && <ErrorBox message={fileError}/>}
          {extracted && <div className="mt-4 rounded-xl border border-line bg-ink p-4"><p className="text-sm font-semibold">Extraction review</p><p className="mt-1 text-xs text-mist">{extracted.notice}</p><div className="mt-3 flex flex-wrap gap-2">{extracted.verifiedFields.map((x)=><span key={x} className="chip !border-emerald-400/40 !text-emerald-300">Verified quote: {x}</span>)}{extracted.missingFields.map((x)=><span key={x} className="chip !border-amber-400/40 !text-amber-200">Needs input: {x}</span>)}</div></div>}
        </div>
        {extracted && <div><h2 className="mb-2 text-lg font-semibold">Review and correct every field</h2><p className="mb-3 text-xs text-mist">Nothing is submitted automatically. Fill missing fields and edit incorrect extraction before analysis.</p>
          <IdeaForm draft={draft} onChange={setDraft} onSubmit={analyze} busy={busy} submitLabel={busy?'Analyzing…':'Analyze idea'}/>
        </div>}
      </section>}

      {tab === 'memory' && <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form className="panel space-y-4 p-5" onSubmit={saveMemory}>
          <div className="flex items-center gap-3"><BixuAvatar small/><div><h2 className="font-semibold">Save a private idea summary</h2><p className="text-xs text-mist">Only saved when you explicitly submit this form.</p></div></div>
          <label className="block text-sm">Memory title<input className="field mt-1" value={memoryTitle} onChange={(e)=>setMemoryTitle(e.target.value)} placeholder="My project idea" required maxLength={120}/></label>
          <label className="block text-sm">Short summary<textarea className="field mt-1" rows={6} value={memorySummary} onChange={(e)=>setMemorySummary(e.target.value)} placeholder="Describe the idea, target user and key differentiator…" required maxLength={2000}/></label>
          <button className="btn btn-primary" disabled={memorySummary.trim().length<20}>I consent: save this summary</button>
          {memorySaved && <p role="status" className="text-xs text-mist">{memorySaved}</p>}
        </form>
        <aside className="panel p-5"><h3 className="font-semibold">What is retained?</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-5 text-mist"><li>Raw ZIP/TXT uploads are parsed in memory and never stored.</li><li>Chat messages are automatically deleted after 24 hours.</li><li>Only summaries you explicitly save are retained until you delete them.</li><li>Saved summaries are retrieval context, not model fine-tuning.</li></ul>
          <h3 className="mt-5 border-t border-line pt-4 font-semibold">Saved private memories</h3>
          {memoryError ? <p className="mt-2 text-xs text-close">{memoryError}</p> : !memories?.length ? <p className="mt-2 text-xs text-mist">No summaries saved yet.</p> : <ul className="mt-2 space-y-3">{memories.map(m=><li key={m.id} className="rounded-lg border border-line p-3"><div className="flex items-start justify-between gap-2"><b className="text-sm">{m.title}</b><button className="text-xs text-close underline" onClick={async()=>{await request('DELETE',`/bixu/memory/${m.id}`);await reloadMemories();}}>Delete</button></div><p className="mt-1 line-clamp-4 whitespace-pre-wrap text-xs text-mist">{m.summary}</p></li>)}</ul>}
        </aside>
      </section>}
      {tab === 'studio' && <BixuPresentationStudio/>}
    </>
  );
}
