import type { Coach, Domain, Idea, Match, Suggestion } from './types';
import { ideaText, projectText } from './match';

const CAPABILITIES: { re: RegExp; title: string; why: string; how: string }[] = [
  { re: /offline|without internet|low.?connectivity/i, title: 'Offline-first operation', why: 'People with patchy networks cannot rely on an online-only product.', how: 'Cache core screens with a service worker, queue writes in IndexedDB and sync when the connection returns.' },
  { re: /multilingual|regional language|translat|vernacular|voice/i, title: 'Voice and regional-language access', why: 'Typing in English excludes many intended users.', how: 'Add speech input and translated prompts for two languages your pilot users speak, then test with them.' },
  { re: /\bsms\b|ivr|whatsapp|feature phone/i, title: 'SMS or messaging fallback', why: 'It reaches people who will not install a new app.', how: 'Expose the single most important action through an SMS or messaging webhook.' },
  { re: /explain|confidence score|evidence|reasoning/i, title: 'Explain every recommendation', why: 'Users act on advice they can check, and judges can verify it.', how: 'Show the inputs, a confidence band and a plain-language reason next to each output.' },
  { re: /consent|encrypt|privacy|anonymi/i, title: 'Visible privacy and consent controls', why: 'Trust and data-protection duties block real deployments.', how: 'Collect the minimum, ask consent per purpose, encrypt at rest and offer export and delete.' },
  { re: /screen reader|accessib|disabilit|wcag/i, title: 'Accessibility as a first-class feature', why: 'It widens the audience and is easy to demonstrate.', how: 'Support keyboard and screen readers, check contrast and add captions; audit against WCAG 2.2 AA.' },
  { re: /feedback|outcome|follow.?up|measure|impact/i, title: 'Close the loop on outcomes', why: 'Proving that the action worked is stronger than making a suggestion.', how: 'Ask for a follow-up result after each recommendation and chart the success rate.' },
  { re: /\bapi\b|integrat|export|interoperab/i, title: 'Integrate with tools already in use', why: 'Adoption is easier when nobody has to re-enter data.', how: 'Offer CSV import and export first, then one API integration your pilot partner needs.' },
  { re: /human review|escalat|verified by|expert/i, title: 'Human-in-the-loop escalation', why: 'Uncertain or high-stakes cases need a person.', how: 'Route low-confidence cases to a reviewer queue and record the decision.' },
];
const AUDIENCES: Record<Domain, string[]> = {
  Healthcare: ['family caregivers', 'community health workers', 'rural pharmacies', 'night-shift nurses', 'people with disabilities', 'migrant workers'],
  Agriculture: ['women-led farming collectives', 'tenant farmers', 'extension officers', 'livestock keepers', 'farm input dealers', 'produce transporters'],
  Education: ['first-generation college students', 'teachers in multigrade classrooms', 'parents with limited literacy', 'adult learners', 'students with dyslexia', 'vocational trainees'],
  Sustainability: ['informal waste workers', 'apartment associations', 'small manufacturers', 'school canteens', 'event organisers', 'municipal field staff'],
  AI: ['non-technical small business owners', 'field teams with poor connectivity', 'auditors', 'people using screen readers', 'local government clerks', 'non-English speakers'],
  'Smart Cities': ['street vendors', 'wheelchair users', 'sanitation crews', 'night-time commuters', 'ward-level officials', 'delivery riders'],
  Other: ['small business owners', 'community organisers', 'public-service teams', 'field operators', 'independent creators', 'local associations'],
};
const USE_CASES: Record<Domain, string[]> = {
  Healthcare: ['post-discharge recovery at home', 'screening camps', 'disaster-relief medical tents'],
  Agriculture: ['crop-insurance claim evidence', 'post-harvest storage', 'drought-season planning'],
  Education: ['exam-season revision', 'bridge courses after school gaps', 'workplace upskilling'],
  Sustainability: ['festival and event cleanup', 'campus resource audits', 'producer take-back programmes'],
  AI: ['front-desk support in public offices', 'audit preparation', 'onboarding new field staff'],
  'Smart Cities': ['monsoon flooding response', 'festival crowd management', 'construction-zone safety'],
  Other: ['small-team operations', 'community service delivery', 'workflow automation'],
};
const s = (title: string, why: string, how: string, basedOn: string[] = []): Suggestion => ({ title, why, how, basedOn });

export function ruleCoach(idea: Idea, matches: Match[]): Coach {
  const records = matches.map((m) => m.project.title);
  const corpus = matches.map((m) => projectText(m.project)).join('\n');
  const mine = ideaText(idea);
  const n = matches.length;
  const gaps = CAPABILITIES.filter((c) => !c.re.test(mine))
    .sort((a, b) => Number(a.re.test(corpus)) - Number(b.re.test(corpus)));
  const absent = (re: RegExp) => !re.test(corpus);

  const unique = idea.features.filter((f) => matches.every((m) => m.onlyMine.includes(f)));
  const differentiation: Suggestion[] = unique.slice(0, 2).map((f) =>
    s(`Lead with “${f}”`, `No close counterpart appears in the ${n} retrieved records, so it is a candidate differentiator.`,
      'Make it the first step of your demo, define one success measure for it and test it with three target users.', records));
  for (const c of gaps) {
    if (differentiation.length >= 5) break;
    differentiation.push(s(c.title, absent(c.re) ? `None of the ${n} retrieved records mentions this. ${c.why}` : `Few of the retrieved records cover this. ${c.why}`, c.how, records));
  }

  const seen = new Set<string>();
  const missingFeatures = matches.flatMap((m) => m.onlyTheirs.map((f) => ({ f, p: m.project.title })))
    .filter(({ f }) => !seen.has(f.toLowerCase()) && seen.add(f.toLowerCase())).slice(0, 4)
    .map(({ f, p }) => s(f, `“${p}” lists this and your idea does not. Users of similar products may expect it.`,
      'Decide whether it is essential to your core flow. If so, build the smallest version; if not, say why you left it out.', [p]));

  const audienceText = `${idea.audience}\n${matches.map((m) => m.project.audience).join('\n')}`.toLowerCase();
  const underservedAudiences = AUDIENCES[idea.domain].filter((a) => !audienceText.includes(a.toLowerCase())).slice(0, 3)
    .map((a) => s(a[0].toUpperCase() + a.slice(1), `Not named as an audience by you or the retrieved records. This is a prompt to research, not proof that nobody serves them.`,
      `Interview five ${a} about how they handle this problem today before changing your design.`, records));

  const useCases = USE_CASES[idea.domain].map((u) => s(u[0].toUpperCase() + u.slice(1), `The retrieved records focus elsewhere; the same core workflow may apply.`,
    `Write a one-page scenario for ${u}, list what data changes and check it with someone who works in that setting.`, records)).slice(0, 3);

  const stackNote = [...new Set(matches.flatMap((m) => m.onlyTheirsTech))].slice(0, 4);
  const technical = [
    ...(stackNote.length ? [s(`Evaluate ${stackNote.join(', ')}`, 'Similar records use these and you did not list them.', 'Time-box a two-hour spike for any that removes work. Skip the rest.', records)] : []),
    s('Measure accuracy or success on a labelled test set', 'A number you can reproduce is more convincing than a live demo alone.', 'Collect 30 to 50 representative cases, record expected results and report the pass rate.'),
    s('Design the failure path', 'Network, model and input errors will happen during judging.', 'Add timeouts, retries, input validation and a cached demo dataset.'),
  ];
  const implementation = [
    s('Run a two-week pilot with one partner', `It shows whether ${idea.audience} will actually use it.`, 'Pick one organisation, agree a single metric and collect a baseline before you start.'),
    s('Name the data source and its owner', 'Projects stall when data has no legal or reliable supply.', 'List each dataset, its licence, refresh rate and who can revoke access.'),
    s('Estimate running cost per user', 'It decides whether the product survives after the hackathon.', 'Total model calls, storage and messaging per active user per month.'),
  ];
  return { source: 'rules', differentiation, missingFeatures, underservedAudiences, useCases, technical, implementation,
    notice: 'Built from fixed rules comparing your text with the retrieved records. No AI model was used.' };
}
