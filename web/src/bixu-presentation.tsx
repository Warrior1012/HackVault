import { useEffect, useRef, useState } from 'react';
import { request, downloadPath } from './backend';
import { ErrorBox, Spinner } from './ui';

type Claim = { claim: string; status: 'verified'|'contradicted'|'outdated'|'unsupported'|'needs_source'; explanation: string; sources: {title:string;url:string}[] };
type Slide = { slideNumber:number; title:string; summary:string; strengths:string[]; issues:{severity:string;category:string;title:string;detail:string;recommendation:string}[]; revisedTitle:string; revisedBullets:string[]; designSuggestions:string[]; speakerNotes:string; claims:Claim[] };
type Review = { documentTitle:string; summary:string; overallScore:number; strengths:string[]; priorities:string[]; slides:Slide[]; openingScript:string; closingScript:string; judgeQuestions:{question:string;suggestedAnswer:string}[]; designSystem:{style:string;palette:string[];typography:string;layout:string}; provider:string; model:string; notice:string; sources:{title:string;url:string}[] };
type Doc = { id:string; parent_id:string|null; filename:string; mime:string; size:number; kind:'source'|'artifact'; createdAt:string };
type Practice = { wordCount:number; wordsPerMinute:number; pace:string; fillerCount:number; longSentences:number; feedback:string[]; notice:string };
type Recognition = { lang:string; continuous:boolean; interimResults:boolean; onresult:((event:any)=>void)|null; onerror:((event:any)=>void)|null; onend:(()=>void)|null; start():void; stop():void };

const tones: Record<Claim['status'],string> = {
  verified:'text-emerald-300 border-emerald-400/30',
  contradicted:'text-rose-300 border-rose-400/30',
  outdated:'text-amber-200 border-amber-400/30',
  unsupported:'text-amber-200 border-amber-400/30',
  needs_source:'text-mist border-line',
};

export function BixuPresentationStudio() {
  const [docs,setDocs] = useState<Doc[]>([]);
  const [docId,setDocId] = useState('');
  const [filename,setFilename] = useState('');
  const [review,setReview] = useState<Review|null>(null);
  const [busy,setBusy] = useState(false);
  const [exporting,setExporting] = useState('');
  const [error,setError] = useState('');
  const [autoMemory,setAutoMemory] = useState(false);
  const [documentConsent,setDocumentConsent] = useState(false);
  const [rehearsalConsent,setRehearsalConsent] = useState(false);
  const [memoryBusy,setMemoryBusy] = useState(false);
  const [transcript,setTranscript] = useState('');
  const [duration,setDuration] = useState(180);
  const [recording,setRecording] = useState(false);
  const [practice,setPractice] = useState<Practice|null>(null);
  const [deckTitle,setDeckTitle] = useState('');
  const [deckBrief,setDeckBrief] = useState('');
  const [deckAudience,setDeckAudience] = useState('Hackathon judges');
  const [deckSlides,setDeckSlides] = useState(8);
  const [deckMinutes,setDeckMinutes] = useState(5);
  const [deckStyle,setDeckStyle] = useState<'modern'|'minimal'|'corporate'|'bold'>('modern');
  const [deckConsent,setDeckConsent] = useState(false);
  const [deckBusy,setDeckBusy] = useState(false);
  const [deckResult,setDeckResult] = useState('');
  const recognition = useRef<Recognition|null>(null);
  const startedAt = useRef(0);

  const refresh = async () => {
    const results = await Promise.all([
      request<Doc[]>('GET','/bixu/presentation/documents'),
      request<{autoMemoryEnabled:boolean}>('GET','/bixu/presentation/preferences'),
    ]);
    setDocs(results[0]); setAutoMemory(results[1].autoMemoryEnabled);
  };
  useEffect(() => {
    let active = true;
    refresh().catch((e:Error)=>{ if(active) setError(e.message); });
    return () => { active = false; try { recognition.current?.stop(); } catch { /* already stopped */ } };
  }, []);

  const upload = async (file?:File) => {
    if(!file) return;
    if(!/\.(pptx|pdf)$/i.test(file.name)) { setError('Upload a .pptx or .pdf file.'); return; }
    if(file.size > 8*1024*1024) { setError('The upload limit is 8 MB.'); return; }
    setBusy(true); setError(''); setReview(null); setDocId(''); setFilename(file.name);
    try {
      const result = await request<{id:string;filename:string;review:Review}>('POST','/bixu/presentation/documents?filename='+encodeURIComponent(file.name),file);
      setDocId(result.id); setFilename(result.filename); setReview(result.review); await refresh();
    } catch(e:any) { setError(e.message || 'Presentation review failed.'); }
    finally { setBusy(false); }
  };
  const createDeck = async () => {
    if (!deckConsent) { setError('Confirm that Bixu may process this brief before generating files.'); return; }
    if (deckBrief.trim().length < 50) { setError('Add at least 50 characters describing your project, idea or topic.'); return; }
    setDeckBusy(true); setError(''); setDeckResult('');
    try {
      const result = await request<{
        title:string; summary:string; provider:string; model:string; notice:string;
        files:{id:string;filename:string;format:string;size:number}[];
      }>('POST','/bixu/presentation/generate',{
        consent:true,title:deckTitle.trim() || 'New presentation',brief:deckBrief.trim(),
        audience:deckAudience.trim() || 'General audience',slideCount:deckSlides,
        durationMinutes:deckMinutes,style:deckStyle,
      });
      setDeckResult(result.provider+' · '+result.model+' — '+result.notice);
      for (const file of result.files) {
        await downloadPath('/bixu/presentation/documents/'+file.id+'/download',file.filename);
      }
      await refresh();
    } catch(e:any) { setError(e.message || 'Could not generate the presentation.'); }
    finally { setDeckBusy(false); }
  };

  const openDoc = async (doc:Doc) => {
    if(doc.kind!=='source') return;
    setBusy(true); setError('');
    try {
      const result = await request<{id:string;filename:string;analysis:Review}>('GET','/bixu/presentation/documents/'+doc.id);
      setDocId(doc.id); setFilename(doc.filename); setReview(result.analysis);
    } catch(e:any) { setError(e.message); }
    finally { setBusy(false); }
  };
  const exportFile = async (format:'pptx'|'pdf'|'script') => {
    if(!docId) return;
    setExporting(format); setError('');
    try {
      const result = await request<{id:string;filename:string}>('POST','/bixu/presentation/documents/'+docId+'/generate',{format});
      await downloadPath('/bixu/presentation/documents/'+result.id+'/download',result.filename); await refresh();
    } catch(e:any) { setError(e.message || 'Export failed.'); }
    finally { setExporting(''); }
  };
  const deleteDoc = async (doc:Doc) => {
    setError('');
    try {
      await request('DELETE','/bixu/presentation/documents/'+doc.id);
      if(doc.id===docId || doc.parent_id===docId) { setDocId(''); setFilename(''); setReview(null); }
      await refresh();
    } catch(e:any) { setError(e.message); }
  };
  const setMemory = async (enabled:boolean) => {
    setMemoryBusy(true); setError('');
    try {
      const result = await request<{autoMemoryEnabled:boolean}>('PUT','/bixu/presentation/preferences',{autoMemoryEnabled:enabled});
      setAutoMemory(result.autoMemoryEnabled);
    } catch(e:any) { setError(e.message); }
    finally { setMemoryBusy(false); }
  };
  const startRecord = () => {
    const w = window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
    const Constructor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if(!Constructor) { setError('Browser speech recognition is unavailable. Paste your transcript instead.'); return; }
    const api = new Constructor();
    api.lang='en-IN'; api.continuous=true; api.interimResults=false;
    api.onresult = (event) => {
      const parts:string[]=[];
      for(let i=0;i<event.results.length;i++) if(event.results[i].isFinal) parts.push(event.results[i][0]?.transcript?.trim()||'');
      setTranscript(parts.filter(Boolean).join(' '));
    };
    api.onerror = () => setError('Speech recognition stopped. You can paste or edit the transcript.');
    api.onend = () => { setRecording(false); if(startedAt.current) setDuration(Math.max(5,Math.round((Date.now()-startedAt.current)/1000))); recognition.current=null; };
    startedAt.current=Date.now(); recognition.current=api; setError('');
    try { api.start(); setRecording(true); } catch { recognition.current=null; setError('Could not start browser speech recognition.'); }
  };
  const stopRecord = () => { try { recognition.current?.stop(); } catch { /* already stopped */ } };
  const analyse = async () => {
    if(!transcript.trim()) { setError('Add or record a rehearsal transcript first.'); return; }
    setBusy(true); setError('');
    try {
      const result = await request<Practice>('POST','/bixu/presentation/rehearsal',{consent:true,transcript,durationSeconds:Math.max(5,duration)});
      setPractice(result);
    } catch(e:any) { setError(e.message); }
    finally { setBusy(false); }
  };
  const date = (value:string) => new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
  const size = (n:number) => n<1048576 ? Math.ceil(n/1024)+' KB' : (n/1048576).toFixed(1)+' MB';

  return <section className="space-y-4">
    <div className="panel space-y-4 p-5">
      <div><p className="eyebrow">CREATE FROM SCRATCH</p><h2 className="mt-1 text-xl font-semibold">Build a new presentation</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-mist">Describe your project or topic. Bixu creates an editable PowerPoint, a slide-format PDF and a separate speaker-script PDF. It uses only the configured free-model routes and falls back to a clearly labelled outline if those routes are unavailable.</p></div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-xs text-mist">Presentation title<input className="field" maxLength={180} placeholder="e.g. Campus food-waste exchange" value={deckTitle} onChange={(e)=>setDeckTitle(e.target.value)}/></label>
        <label className="space-y-1 text-xs text-mist">Audience<input className="field" maxLength={500} value={deckAudience} onChange={(e)=>setDeckAudience(e.target.value)}/></label>
        <label className="space-y-1 text-xs text-mist">Number of slides
          <select className="field" value={deckSlides} onChange={(e)=>setDeckSlides(Number(e.target.value))}>{[4,5,6,7,8,9,10,11,12,13,14,15,16].map((n)=><option key={n} value={n}>{n} slides</option>)}</select>
        </label>
        <label className="space-y-1 text-xs text-mist">Presentation duration
          <select className="field" value={deckMinutes} onChange={(e)=>setDeckMinutes(Number(e.target.value))}>{[2,3,5,7,10,12,15,20,25,30].map((n)=><option key={n} value={n}>{n} minutes</option>)}</select>
        </label>
        <label className="space-y-1 text-xs text-mist md:col-span-2">Design direction
          <select className="field" value={deckStyle} onChange={(e)=>setDeckStyle(e.target.value as typeof deckStyle)}>
            <option value="modern">Modern editorial</option><option value="minimal">Minimal</option><option value="corporate">Corporate</option><option value="bold">Bold / high contrast</option>
          </select>
        </label>
      </div>
      <label className="block space-y-1 text-xs text-mist">Project / topic brief
        <textarea className="field" rows={6} minLength={50} maxLength={8000} placeholder="Explain the problem, target users, solution, features, technology, evidence, constraints and what you want the audience to remember. Separate implemented features from planned work." value={deckBrief} onChange={(e)=>setDeckBrief(e.target.value)}/>
        <span className="block text-right">{deckBrief.length}/8000</span>
      </label>
      <label className="flex items-start gap-2 text-xs leading-5 text-mist"><input type="checkbox" checked={deckConsent} onChange={(e)=>setDeckConsent(e.target.checked)}/> I agree to send this brief to the configured AI provider for this presentation generation. Generated files will be stored privately in my HackVault account until I delete them.</label>
      <div className="flex flex-wrap items-center gap-3"><button className="btn btn-primary" disabled={deckBusy || !deckConsent || deckBrief.trim().length<50} onClick={()=>void createDeck()}>{deckBusy?'Creating PPTX and PDFs…':'Generate new PPTX + PDFs'}</button><span className="text-xs text-mist">Creates 3 files: editable PPTX, slide PDF and speaker-script PDF.</span></div>
      {deckBusy && <Spinner label="Bixu is building your presentation and speaker script…"/>}
      {deckResult && <p className="rounded-lg border border-line p-3 text-xs leading-5 text-mist">{deckResult}</p>}
    </div>
    <div className="panel space-y-4 p-5">
      <div><p className="eyebrow">BIXU STUDIO</p><h2 className="mt-1 text-xl font-semibold">Presentation intelligence</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-mist">Upload a PPTX or PDF. Bixu reviews the story, slide content, layout signals, factual claims, speaker script and likely judge questions.</p></div>
      <label className="mb-3 flex items-start gap-2 text-xs leading-5 text-mist"><input type="checkbox" checked={documentConsent} onChange={(e)=>setDocumentConsent(e.target.checked)}/> I understand the document is sent to the configured AI provider for analysis and saved privately in my HackVault account until I delete it.</label>
      <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-sky-400/40 bg-sky-400/5 p-7 text-center hover:bg-sky-400/10">
        <span className="text-2xl text-sky-300">↑</span><b className="mt-2 text-sm">Choose a PPTX or PDF</b>
        <span className="mt-1 text-xs text-mist">Maximum 8 MB · up to 40 slides · stored privately in your account</span>
        <input className="sr-only" type="file" accept=".pptx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation" onChange={(e)=>{if(!documentConsent){setError('Confirm document-processing consent before uploading.');e.currentTarget.value='';return;}void upload(e.target.files?.[0]);e.currentTarget.value='';}}/>
      </label>
      {busy && <Spinner label="Bixu is processing the document…" />}
      {error && <ErrorBox message={error}/>}
      {review && <div className="flex flex-wrap items-center gap-2">
        <span className="chip !border-sky-400/40 !text-sky-300">{review.provider} · {review.model}</span><span className="chip">Score {review.overallScore}/100</span>
        <button className="btn btn-ghost" onClick={()=>void downloadPath('/bixu/presentation/documents/'+docId+'/download',filename)}>Download original</button>
      </div>}
    </div>
    {review && <div className="space-y-4">
      <div className="panel grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <div><h3 className="text-lg font-semibold">{review.documentTitle}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-mist">{review.summary}</p>
          <h4 className="mt-4 text-sm font-semibold">Highest-impact improvements</h4><ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">{review.priorities.map((x,i)=><li key={i}>{x}</li>)}</ol></div>
        <aside className="rounded-xl border border-line bg-ink/60 p-4"><p className="eyebrow">DESIGN DIRECTION</p><p className="mt-2 text-sm font-semibold">{review.designSystem.style}</p>
          <p className="mt-2 text-xs text-mist">{review.designSystem.typography}</p><div className="mt-3 flex gap-2">{review.designSystem.palette.map((hex,i)=><span key={i} title={hex} className="size-7 rounded-lg border border-white/20" style={{backgroundColor:/^#[0-9a-f]{6}$/i.test(hex)?hex:'#64748b'}}/>)}</div>
          <p className="mt-3 text-xs leading-5 text-mist">{review.designSystem.layout}</p></aside>
      </div>
      {review.strengths.length>0 && <div className="panel p-5"><h3 className="font-semibold">What is already working</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-mist">{review.strengths.map((x,i)=><li key={i}>{x}</li>)}</ul></div>}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" disabled={!!exporting} onClick={()=>void exportFile('pptx')}>{exporting==='pptx'?'Building PPTX…':'Generate redesigned PPTX'}</button>
        <button className="btn btn-ghost" disabled={!!exporting} onClick={()=>void exportFile('pdf')}>{exporting==='pdf'?'Building PDF…':'Export review PDF'}</button>
        <button className="btn btn-ghost" disabled={!!exporting} onClick={()=>void exportFile('script')}>{exporting==='script'?'Building script…':'Export speaker script PDF'}</button>
      </div>
      <p className="text-xs leading-5 text-mist">Bixu creates a fresh editable deck using its own theme and revised text. It does not overwrite the original or preserve complex animations. PPTX visual feedback uses text, shape and layout metadata, not a rendered screenshot audit. For PDF, Gemini can inspect page visuals when its document input is available.</p>
      <div className="space-y-3"><h3 className="text-lg font-semibold">Slide-by-slide review</h3>
        {review.slides.map((slide)=><article key={slide.slideNumber} className="panel space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="eyebrow">SLIDE {slide.slideNumber}</p><h4 className="mt-1 font-semibold">{slide.title}</h4></div><span className="chip">{slide.issues.length} issues · {slide.claims.length} claims</span></div>
          <p className="text-sm text-mist">{slide.summary}</p>
          {slide.strengths.length>0 && <div><p className="text-xs font-semibold text-emerald-300">Strengths</p><ul className="mt-1 list-disc pl-5 text-sm text-mist">{slide.strengths.map((x,i)=><li key={i}>{x}</li>)}</ul></div>}
          {slide.issues.length>0 && <div className="space-y-2"><p className="text-xs font-semibold">Issues and fixes</p>{slide.issues.map((item,i)=><div key={i} className="rounded-lg border border-line p-3"><div className="flex flex-wrap gap-2"><span className="chip">{item.severity}</span><b className="text-sm">{item.title}</b></div><p className="mt-1 text-xs text-mist">{item.detail}</p><p className="mt-1 text-sm">Recommendation: {item.recommendation}</p></div>)}</div>}
          <div className="grid gap-3 lg:grid-cols-2"><div className="rounded-lg border border-line p-3"><p className="eyebrow">REVISED CONTENT</p><b className="mt-1 block text-sm">{slide.revisedTitle}</b><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-mist">{slide.revisedBullets.map((x,i)=><li key={i}>{x}</li>)}</ul></div>
            <div className="rounded-lg border border-line p-3"><p className="eyebrow">DESIGN SUGGESTIONS</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-mist">{slide.designSuggestions.map((x,i)=><li key={i}>{x}</li>)}</ul></div></div>
          <details className="rounded-lg border border-line p-3"><summary className="cursor-pointer text-sm font-semibold">Speaker notes</summary><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-mist">{slide.speakerNotes}</p></details>
          {slide.claims.length>0 && <div className="space-y-2"><p className="text-xs font-semibold">Factual claim checks</p>{slide.claims.map((claim,i)=><div key={i} className="rounded-lg border border-line p-3"><div className="flex flex-wrap items-center gap-2"><span className={'chip '+tones[claim.status]}>{claim.status.replace('_',' ')}</span><p className="text-sm font-medium">{claim.claim}</p></div>
            <p className="mt-1 text-xs text-mist">{claim.explanation}</p>{claim.sources.length>0 && <div className="mt-2 flex flex-wrap gap-3">{claim.sources.map((s,j)=><a key={j} className="text-xs text-sky-300 underline" href={s.url} target="_blank" rel="noreferrer">{s.title}</a>)}</div>}</div>)}</div>}
        </article>)}
      </div>
      <div className="panel space-y-3 p-5"><h3 className="font-semibold">Presentation script and judge preparation</h3>
        <div><p className="eyebrow">OPENING</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-mist">{review.openingScript}</p></div>
        <div><p className="eyebrow">CLOSING</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-mist">{review.closingScript}</p></div>
        <h4 className="border-t border-line pt-3 text-sm font-semibold">Likely judge questions</h4>
        {review.judgeQuestions.map((q,i)=><details key={i} className="rounded-lg border border-line p-3"><summary className="cursor-pointer text-sm font-medium">{q.question}</summary><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-mist">{q.suggestedAnswer}</p></details>)}
      </div>
      {review.sources.length>0 && <div className="panel p-5"><h3 className="font-semibold">Search-grounded sources</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-sm">{review.sources.map((s,i)=><li key={i}><a className="text-sky-300 underline" href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul></div>}
      <p className="text-xs leading-5 text-mist">{review.notice}</p>
    </div>}
    <div className="panel space-y-3 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Private learning memory</h3><p className="mt-1 text-xs text-mist">When enabled, Bixu can save stable, non-sensitive user and project preferences from future chats and document reviews.</p></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={autoMemory} disabled={memoryBusy} onChange={(e)=>void setMemory(e.target.checked)}/> Enable automatic memory</label></div>
      <p className="text-xs leading-5 text-mist">Off by default. When you enable it, Bixu may save non-sensitive context. Documents stay private in your account until deleted. Memory is retrieval context, not model training. Disable this anytime; saved memories can be deleted in the Learning Memory tab.</p></div>
    <div className="panel space-y-3 p-5"><div><h3 className="font-semibold">Rehearsal coach</h3><p className="mt-1 text-xs leading-5 text-mist">Paste a transcript or use browser speech recognition. Your browser may send speech audio to its configured recognition service; HackVault does not store the audio. The transcript is sent to Bixu only when you submit it. Bixu measures pace, filler words and sentence length, not confidence, anxiety or emotions.</p></div>
      <label className="flex items-start gap-2 text-xs leading-5 text-mist"><input type="checkbox" checked={rehearsalConsent} onChange={(e)=>setRehearsalConsent(e.target.checked)}/> I consent to share this rehearsal transcript with Bixu for delivery feedback. It will not be saved as an audio recording.</label>
      <div className="flex flex-wrap items-center gap-2"><button className="btn btn-ghost" onClick={recording?stopRecord:startRecord}>{recording?'Stop microphone':'Record rehearsal transcript'}</button>
        <label className="flex items-center gap-2 text-xs text-mist">Duration (seconds)<input className="field !w-28" type="number" min={5} max={3600} value={duration} onChange={(e)=>setDuration(Math.max(5,Math.min(3600,Number(e.target.value)||5)))}/></label></div>
      <textarea className="field" rows={5} maxLength={20000} placeholder="Paste or record what you said…" value={transcript} onChange={(e)=>setTranscript(e.target.value)}/>
      <div className="flex flex-wrap items-center gap-3"><button className="btn btn-primary" disabled={busy || !transcript.trim() || !rehearsalConsent} onClick={()=>void analyse()}>{busy?'Analysing…':'Analyse my rehearsal'}</button><span className="text-xs text-mist">Submitting explicitly shares this transcript for this analysis; no audio recording is stored.</span></div>
      {practice && <div className="rounded-xl border border-line bg-ink/60 p-4"><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['Words',practice.wordCount],['Words/min',practice.wordsPerMinute],['Fillers',practice.fillerCount],['Long sentences',practice.longSentences]].map(([label,value])=><div key={label} className="rounded-lg border border-line p-3"><p className="text-xs text-mist">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value}</p></div>)}</div>
        <p className="mt-3 text-sm font-semibold">Pace: {practice.pace}</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-mist">{practice.feedback.map((x,i)=><li key={i}>{x}</li>)}</ul><p className="mt-3 text-xs text-mist">{practice.notice}</p></div>}
    </div>
    <div className="panel p-5"><div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Your private Bixu files</h3><button className="text-xs text-sky-300 underline" onClick={()=>void refresh()}>Refresh</button></div>
      {!docs.length ? <p className="mt-2 text-sm text-mist">No documents saved yet.</p> : <ul className="mt-3 divide-y divide-line">{docs.map((doc)=><li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><button className="text-left text-sm font-medium hover:text-sky-300" disabled={doc.kind!=='source'} onClick={()=>void openDoc(doc)}>{doc.filename}</button><p className="mt-1 text-xs text-mist">{doc.kind} · {size(doc.size)} · {date(doc.createdAt)}</p></div>
        <div className="flex items-center gap-3"><button className="text-xs text-sky-300 underline" onClick={()=>void downloadPath('/bixu/presentation/documents/'+doc.id+'/download',doc.filename)}>Download</button><button className="text-xs text-rose-300 underline" onClick={()=>void deleteDoc(doc)}>Delete</button></div>
      </li>)}</ul>}
    </div>
  </section>;
}
