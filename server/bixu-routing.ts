export type BixuTask =
  | 'casual_chat' | 'brainstorming' | 'deep_reasoning' | 'design_ux'
  | 'business_strategy' | 'pdf_content' | 'long_document'
  | 'sprint_planning' | 'pitch_coaching' | 'general';
export type BixuRouteProvider = 'gemini' | 'groq' | 'openrouter' | 'nvidia';
export type BixuRouteStep = { provider: BixuRouteProvider; model: string };

const M = {
  geminiFast: 'gemini-3.8-flash',
  geminiLite: 'gemini-3.5-flash-lite',
  groqFast: 'qwen/qwen3.8-27b',
  groqReasoning: 'openai/gpt-oss-120b',
  openRouterDesign: 'google/gemma-4-31b-it:free',
  nvidiaDemo: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
} as const;

const ROUTES: Record<BixuTask, readonly BixuRouteStep[]> = {
  casual_chat: [
    { provider: 'groq', model: M.groqFast },
    { provider: 'gemini', model: M.geminiLite },
    { provider: 'gemini', model: M.geminiFast },
    { provider: 'openrouter', model: M.openRouterDesign },
  ],
  brainstorming: [
    { provider: 'groq', model: M.groqFast },
    { provider: 'openrouter', model: M.openRouterDesign },
    { provider: 'gemini', model: M.geminiFast },
    { provider: 'gemini', model: M.geminiLite },
  ],
  deep_reasoning: [
    { provider: 'groq', model: M.groqReasoning },
    { provider: 'gemini', model: M.geminiFast },
    { provider: 'openrouter', model: M.openRouterDesign },
    { provider: 'gemini', model: M.geminiLite },
  ],
  design_ux: [
    { provider: 'openrouter', model: M.openRouterDesign },
    { provider: 'groq', model: M.groqFast },
    { provider: 'gemini', model: M.geminiFast },
    { provider: 'gemini', model: M.geminiLite },
  ],
  business_strategy: [
    { provider: 'groq', model: M.groqReasoning },
    { provider: 'gemini', model: M.geminiFast },
    { provider: 'openrouter', model: M.openRouterDesign },
    { provider: 'gemini', model: M.geminiLite },
  ],
  pdf_content: [
    { provider: 'groq', model: M.groqReasoning },
    { provider: 'gemini', model: M.geminiLite },
    { provider: 'gemini', model: M.geminiFast },
    { provider: 'openrouter', model: M.openRouterDesign },
  ],
  long_document: [
    { provider: 'gemini', model: M.geminiLite },
    { provider: 'gemini', model: M.geminiFast },
    { provider: 'openrouter', model: M.openRouterDesign },
    { provider: 'groq', model: M.groqFast },
  ],
  sprint_planning: [
    { provider: 'groq', model: M.groqFast },
    { provider: 'groq', model: M.groqReasoning },
    { provider: 'gemini', model: M.geminiLite },
    { provider: 'gemini', model: M.geminiFast },
  ],
  pitch_coaching: [
    { provider: 'groq', model: M.groqFast },
    { provider: 'gemini', model: M.geminiLite },
    { provider: 'gemini', model: M.geminiFast },
    { provider: 'openrouter', model: M.openRouterDesign },
  ],
  general: [
    { provider: 'groq', model: M.groqFast },
    { provider: 'gemini', model: M.geminiLite },
    { provider: 'openrouter', model: M.openRouterDesign },
    { provider: 'gemini', model: M.geminiFast },
  ],
};


export type BixuLanguage = 'english' | 'hinglish' | 'hindi';
export type BixuHistoryTurn = { role: 'user' | 'assistant'; content: string };

const ROMAN_HINDI_MARKERS = new Set([
  'mujhe', 'muje', 'mujhko', 'mereko', 'bta', 'btao', 'bata', 'batao',
  'samjha', 'samjhao', 'smjha', 'bana', 'bna', 'banao', 'banado', 'banade',
  'kaise', 'kese', 'kya', 'kyu', 'kyun', 'hai', 'hain', 'h', 'nahi', 'nhi',
  'chahiye', 'chahie', 'isko', 'iska', 'iske', 'yeh', 'ye', 'voh', 'woh',
  'bhai', 'yaar', 'acha', 'achha', 'theek', 'thik', 'karna', 'karo',
  'krna', 'krdo', 'krde', 'dikhao', 'dikha', 'likho', 'likh', 'bhejo',
  'puchenge', 'pucho', 'mera', 'meri', 'mere', 'mein', 'me', 'ke', 'ki',
  'ka', 'ko', 'se', 'aur', 'ab', 'ek', 'de', 'do', 'dede', 'dedo',
]);

/** Detects the language of the latest user message without requiring a language command. */
export function detectBixuLanguage(message: string): BixuLanguage {
  const text = message.normalize('NFKC').toLowerCase();
  const devanagariCount = (text.match(/[\u0900-\u097f]/g) ?? []).length;
  const latinCount = (text.match(/[a-z]/g) ?? []).length;
  const words = text.match(/[a-z]+/g) ?? [];
  const markerCount = words.filter((word) => ROMAN_HINDI_MARKERS.has(word)).length;

  if (devanagariCount > 0) {
    return markerCount > 0 && latinCount > devanagariCount ? 'hinglish' : 'hindi';
  }
  if (markerCount >= 2 || words.some((word) => /^(mujhe|mereko|btao|batao|samjhao|banao|kaise|kyun|nahi|chahiye|bhai|yaar|acha|achha)$/.test(word))) {
    return 'hinglish';
  }
  return 'english';
}

const INTENT_EXPANSIONS: [RegExp, string][] = [
  [/\b(?:mujhe|muje|mujhko|mujko|mereko)\b/g, ' i '],
  [/\b(?:mera|meri|mere)\b/g, ' my '],
  [/\b(?:isko|iska|iske|isey|isse|yeh|ye|voh|woh|usko|uska)\b/g, ' this '],
  [/\b(?:ke liye|k liye|kliye)\b/g, ' for '],
  [/\b(?:judge|judges) kya puch(?:enge|ega|oge|te)\b/g, ' judge questions ask '],
  [/\b(?:ideas? do|ideas? de|idea bata|idea bta|kuch ideas? suggest)\b/g, ' suggest ideas brainstorm '],
  [/\b(?:samjha do|samjha de|samjhao|samjha|smjha do|smjhao|smjha)\b/g, ' explain '],
  [/\b(?:bata do|bata de|batao|bata|bta do|bta de|btao|bta)\b/g, ' explain tell '],
  [/\b(?:bana do|bana de|banao|banado|banade|bna do|bna de|bnao|bna)\b/g, ' create make '],
  [/\b(?:likh do|likh de|likho|likh)\b/g, ' write '],
  [/\b(?:dikha do|dikha de|dikhao|dikha)\b/g, ' show '],
  [/\b(?:bhej do|bhej de|bhejo|bhej)\b/g, ' send '],
  [/\b(?:kar do|kar de|kardo|karde|karo|karna|krdo|krde|krna|kr)\b/g, ' do '],
  [/\b(?:ghante? bache|hours? bache|time bacha)\b/g, ' hours left '],
  [/\b(?:kami|khamiyan|khami|galtiyan|galti|dikkat)\b/g, ' gaps weaknesses issues '],
  [/\b(?:kya|kyaa)\b/g, ' what '],
  [/\b(?:kaise|kaisa|kese|kesey)\b/g, ' how '],
  [/\b(?:kyu|kyun|q)\b/g, ' why '],
  [/\b(?:nahi|nhi|nahin)\b/g, ' not '],
  [/\b(?:chahiye|chahie)\b/g, ' need '],
  [/\b(?:plz|pls)\b/g, ' please '],
  [/\b(?:pptx?|powerpoint|power point)\b/g, ' presentation slides '],
  [/\b(?:presenation|presentaion|prezentation)\b/g, ' presentation slides '],
  [/\b(?:sumarize|summry|summrise|summarise)\b/g, ' summarize '],
  [/\b(?:anlyse|analize|analys|analyse)\b/g, ' analyze '],
  [/\b(?:reherse|rehearsel)\b/g, ' rehearse '],
  [/\b(?:ideaa|ideya)\b/g, ' idea '],
];

/** Expands common Roman-Hindi phrases and typo variants for task detection only.
 * The original user text is never rewritten before it is sent to the language model.
 */
export function normalizeBixuIntentText(message: string): string {
  let text = message.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'");
  for (const [pattern, replacement] of INTENT_EXPANSIONS) text = text.replace(pattern, replacement);
  return text.replace(/[\u200b-\u200d]/g, ' ').replace(/[^a-z0-9\s&']/g, ' ').replace(/\s+/g, ' ').trim();
}

function detectTaskFromText(text: string): BixuTask {
  if (text.length >= 1800 || /\b(problem statement|rulebook|rules document|organizer guidelines|evaluation criteria|eligibility criteria|submission guidelines|read this document|summari[sz]e this document|analy[sz]e this document)\b/.test(text)) return 'long_document';
  if (/\b(pdf|presentation|slides?|slide deck|deck|synopsis|abstract|judge q\s*&\s*a sheet)\b/.test(text)) return 'pdf_content';
  if (/\b(devil'?s advocate|deep reasoning|deep analysis|find (the )?(flaws|loopholes|weaknesses|gaps)|flaws? in (my|this|the) idea|weakness(es)?|loopholes?|gaps? in (my|this|the) idea|judge(s)? will (challenge|attack|question)|feasibility analysis|critical review|stress test|review my idea|improve my idea|gaps? weaknesses|issues)\b/.test(text)) return 'deep_reasoning';
  if (/\b(ui|ux|wireframe|user journey|screen flow|landing page|design system|color palette|colour palette|product design|onboarding flow|visual design)\b/.test(text)) return 'design_ux';
  if (/\b(business model|monetiz|revenue model|pricing strategy|competitor|market size|go to market|b2b|b2c|judge score|score (my|this|the) idea|rubric score|business plan)\b/.test(text)) return 'business_strategy';
  if (/\b(last hour|last-minute|deadline|hours? left|minutes? left|sprint plan|sprint planning|24[- ]hour|36[- ]hour|48[- ]hour|mvp plan|build plan|divide (the )?work|team task allocation|plan my (work|tasks))\b/.test(text)) return 'sprint_planning';
  if (/\b(pitch|rehears|stage presentation|opening statement|elevator pitch|mock judge|judge questions|questions? (will|might|can) judges? ask|judge questions ask)\b/.test(text)) return 'pitch_coaching';
  if (/\b(brainstorm|brainstorming|idea|ideas|ideate|what should i build|suggest (a |some )?(project|ideas?)|project concepts|problem to solve|suggest ideas|build ideas)\b/.test(text)) return 'brainstorming';
  if (/^(hi|hey|hello|yo|good morning|good afternoon|good evening|thanks|thank you|ok|okay|hmm|sup|namaste|shukriya)(?:\s+bixu)?[!.?,\s]*$/.test(text)) return 'casual_chat';
  return 'general';
}

function detectDevanagariTask(message: string): BixuTask {
  const text = message.normalize('NFKC').toLowerCase();
  if (/नियम|नियमावली|दिशानिर्देश|मूल्यांकन मानदंड|पात्रता|दस्तावेज|दस्तावेज़|फ़ाइल|फाइल/.test(text)
    && /पढ़|समझ|सारांश|संक्षेप|विश्लेषण|समीक्षा|जांच|बताओ/.test(text)) return 'long_document';
  if (/पीडीएफ|पीपीटी|प्रेजेंटेशन|प्रस्तुति|स्लाइड|डेक/.test(text)) return 'pdf_content';
  if (/कमियां|कमियाँ|कमज़ोरियां|कमजोरियां|खामियां|खामियाँ|गलतियां|गलतियाँ|जोखिम|दिक्कत|आलोचना|कमजोर/.test(text)) return 'deep_reasoning';
  if (/डिजाइन|डिज़ाइन|यूआई|यूएक्स|वायरफ्रेम|लेआउट|यूजर जर्नी/.test(text)) return 'design_ux';
  if (/बिजनेस मॉडल|व्यापार मॉडल|कमाई|कीमत|बाजार|बाज़ार|प्रतिस्पर्धी|मार्केट/.test(text)) return 'business_strategy';
  if (/(घंटे|घंटा|मिनट|डेडलाइन|समय).*(प्लान|योजना|काम बांट|एमवीपी)|(प्लान|योजना).*(घंटे|मिनट|डेडलाइन)/.test(text)) return 'sprint_planning';
  if (/पिच|जज|निर्णायक|सवाल|प्रश्न|रिहर्सल|डेमो/.test(text)) return 'pitch_coaching';
  if (/आइडिया|विचार|सुझाव|क्या बनाऊं|क्या बनाना चाहिए/.test(text)) return 'brainstorming';
  if (/^(नमस्ते|नमस्कार|धन्यवाद|शुक्रिया|ठीक है)[।.!?,\s]*$/.test(text)) return 'casual_chat';
  return 'general';
}

function isContextualFollowUp(text: string): boolean {
  return text.length <= 180 && /^(and|also|more|continue|same|this|that|it|these|those|isko|iss|ye|aur|ab|haan|han|yes|ok|okay|thoda|short|shorter|shorten|longer|detail|explain|elaborate|rewrite|improve|expand|change|add|remove|make it|what about|then|next|bhi)\b/.test(text);
}

/** Uses recent user context for short follow-ups such as "isko short kar do" or "aur detail?". */
export function detectBixuTask(message: string, history: BixuHistoryTurn[] = []): BixuTask {
  const devanagariTask = detectDevanagariTask(message);
  if (devanagariTask !== 'general') return devanagariTask;
  const text = normalizeBixuIntentText(message);
  const current = detectTaskFromText(text);
  if (current !== 'general' || !isContextualFollowUp(text)) return current;
  const previousUser = [...history].reverse().find((turn) => turn.role === 'user' && turn.content.trim());
  return previousUser ? detectTaskFromText(normalizeBixuIntentText(previousUser.content)) : current;
}

/** Builds English-index search terms from the current request and, for a follow-up, its context. */
export function expandBixuSearchText(message: string, history: BixuHistoryTurn[] = []): string {
  const current = normalizeBixuIntentText(message);
  const previousUser = [...history].reverse().find((turn) => turn.role === 'user' && turn.content.trim());
  const source = previousUser && isContextualFollowUp(current)
    ? normalizeBixuIntentText(previousUser.content + ' ' + message)
    : current;
  const stop = new Set(['i', 'my', 'this', 'that', 'for', 'what', 'how', 'why', 'do', 'explain', 'tell', 'show', 'create', 'make', 'write', 'send', 'suggest', 'need', 'please', 'something', 'not', 'and', 'the', 'a', 'an', 'to', 'of', 'in', 'on', 'at', 'me', 'it', 'with']);
  return source.split(/\s+/).filter((word) => word.length > 2 && !stop.has(word)).slice(0, 12).join(' ');
}

/**
 * NVIDIA is used selectively: first for long documents (1M-context use case),
 * and after Groq's GPT-OSS for deep reasoning. Casual chat never consumes it.
 */
export function routeForBixuTask(task: BixuTask, nvidiaDemoEnabled = false): BixuRouteStep[] {
  const route = [...ROUTES[task]];
  if (!nvidiaDemoEnabled) return route;

  const nvidiaStep: BixuRouteStep = { provider: 'nvidia', model: M.nvidiaDemo };
  if (task === 'long_document') {
    route.unshift(nvidiaStep);
  } else if (task === 'deep_reasoning') {
    const groqIndex = route.findIndex((step) => step.provider === 'groq');
    route.splice(groqIndex >= 0 ? groqIndex + 1 : 0, 0, nvidiaStep);
  }
  return route;
}
