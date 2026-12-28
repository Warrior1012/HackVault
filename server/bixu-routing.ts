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

/** Deterministic routing avoids spending API tokens just to classify every user message. */
export function detectBixuTask(message: string): BixuTask {
  const text = message.trim().toLowerCase();
  if (text.length >= 1800 || /\b(problem statement|rulebook|rules document|organizer guidelines|evaluation criteria|eligibility criteria|submission guidelines|read this document|summarize this document|analyse this document|analyze this document)\b/.test(text)) return 'long_document';
  if (/\b(pdf|pitch deck|synopsis|abstract|slide deck|slides|presentation outline|judge q\s*&\s*a sheet)\b/.test(text)) return 'pdf_content';
  if (/\b(devil'?s advocate|deep reasoning|deep analysis|find (the )?(flaws|loopholes|weaknesses)|flaws? in (my|this|the) idea|judge(s)? will (challenge|attack|question)|feasibility analysis|critical review|stress test this idea)\b/.test(text)) return 'deep_reasoning';
  if (/\b(ui|ux|wireframe|user journey|screen flow|landing page|design system|color palette|colour palette|product design|onboarding flow)\b/.test(text)) return 'design_ux';
  if (/\b(business model|monetiz|revenue model|pricing strategy|competitor|market size|go to market|b2b|b2c|judge score|score (my|this|the) idea|rubric score)\b/.test(text)) return 'business_strategy';
  if (/\b(last hour|last-minute|deadline|hours? left|minutes? left|sprint plan|sprint planning|24[- ]hour|48[- ]hour|mvp plan|build plan|divide (the )?work|team task allocation)\b/.test(text)) return 'sprint_planning';
  if (/\b(pitch|rehears|stage presentation|opening statement|elevator pitch|mock judge|judge questions)\b/.test(text)) return 'pitch_coaching';
  if (/\b(brainstorm|brainstorming|idea|ideas|ideate|what should i build|suggest (a |some )?(project|ideas?)|project concepts|problem to solve)\b/.test(text)) return 'brainstorming';
  if (/^(hi|hey|hello|yo|good morning|good afternoon|good evening|thanks|thank you|ok|okay|hmm|sup)(?:\s+bixu)?[!.?,\s]*$/.test(text)) return 'casual_chat';
  return 'general';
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
