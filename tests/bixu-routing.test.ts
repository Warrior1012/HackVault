import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectBixuLanguage, detectBixuTask, expandBixuSearchText, routeForBixuTask } from '../server/bixu-routing';

test('intent detection classifies common Bixu tasks deterministically',()=>{
  assert.equal(detectBixuTask('Hi Bixu'),'casual_chat');
  assert.equal(detectBixuTask('Brainstorm ideas for a climate hackathon'),'brainstorming');
  assert.equal(detectBixuTask('Find flaws in my idea and act as devils advocate'),'deep_reasoning');
  assert.equal(detectBixuTask('Design a UI wireframe and landing page flow'),'design_ux');
  assert.equal(detectBixuTask('Score my business model and compare competitors'),'business_strategy');
  assert.equal(detectBixuTask('Create a 10-slide pitch deck PDF'),'pdf_content');
  assert.equal(detectBixuTask('There are 2 hours left; make a sprint plan'),'sprint_planning');
  assert.equal(detectBixuTask('Help me rehearse my stage pitch'),'pitch_coaching');
  assert.equal(detectBixuTask('Analyse this problem statement and judging rubric'),'long_document');
});

test('task routes choose specialist models and NVIDIA stays demo-only',()=>{
  assert.deepEqual(routeForBixuTask('casual_chat')[0],{provider:'groq',model:'qwen/qwen3.8-27b'});
  assert.deepEqual(routeForBixuTask('deep_reasoning')[0],{provider:'groq',model:'openai/gpt-oss-120b'});
  assert.deepEqual(routeForBixuTask('design_ux')[0],{provider:'openrouter',model:'google/gemma-4-31b-it:free'});
  assert.deepEqual(routeForBixuTask('long_document')[0],{provider:'gemini',model:'gemini-3.5-flash-lite'});
  assert.deepEqual(routeForBixuTask('pdf_content')[0],{provider:'groq',model:'openai/gpt-oss-120b'});
  assert.equal(routeForBixuTask('deep_reasoning').some(x=>x.provider==='nvidia'),false);
  const deepWithNvidia = routeForBixuTask('deep_reasoning',true);
  assert.deepEqual(deepWithNvidia[0],{provider:'groq',model:'openai/gpt-oss-120b'});
  assert.deepEqual(deepWithNvidia[1],{provider:'nvidia',model:'nvidia/nemotron-3.5-super-vl-120b-a12b'});

  const docsWithNvidia = routeForBixuTask('long_document',true);
  assert.deepEqual(docsWithNvidia[0],{provider:'nvidia',model:'nvidia/nemotron-3.5-super-vl-120b-a12b'});
  assert.deepEqual(docsWithNvidia[1],{provider:'gemini',model:'gemini-3.5-flash-lite'});
  assert.equal(routeForBixuTask('casual_chat',true).some(x=>x.provider==='nvidia'),false);
  assert.equal(routeForBixuTask('design_ux',true).some(x=>x.provider==='nvidia'),false);
});


test('Roman Hindi and Hinglish requests map to the right task without fixed syntax',()=>{
  assert.equal(detectBixuTask('bhai mujhe climate hackathon ke liye 5 ideas de'),'brainstorming');
  assert.equal(detectBixuTask('mere idea ki kami aur weakness bata'),'deep_reasoning');
  assert.equal(detectBixuTask('judge kya puchenge'),'pitch_coaching');
  assert.equal(detectBixuTask('iska ppt bana de'),'pdf_content');
  assert.equal(detectBixuTask('UI ka design bana ke de'),'design_ux');
  assert.equal(detectBixuTask('2 ghante bache hain; kal tak MVP plan bana'),'sprint_planning');
  assert.equal(detectBixuTask('meri app ka business model check kar'),'business_strategy');
  assert.equal(detectBixuTask('mujhe ek presenation bna de'),'pdf_content');
});

test('language detection distinguishes English, Roman Hindi and Devanagari Hindi',()=>{
  assert.equal(detectBixuLanguage('Can you help me make a pitch deck?'),'english');
  assert.equal(detectBixuLanguage('bhai mujhe ek PPT bana ke do'),'hinglish');
  assert.equal(detectBixuLanguage('मुझे एक PPT बना दो'),'hindi');
});

test('short follow-ups inherit the previous task and search context',()=>{
  const history = [{ role: 'user' as const, content: 'Brainstorm ideas for a climate hackathon' }];
  assert.equal(detectBixuTask('aur detail mein samjha de', history),'brainstorming');
  const search = expandBixuSearchText('aur detail mein bata', history);
  assert.match(search,/climate/);
  assert.match(search,/hackathon/);
});


test('common Hindi-script task phrases are recognized too',()=>{
  assert.equal(detectBixuTask('मुझे पाँच आइडिया बताओ'),'brainstorming');
  assert.equal(detectBixuTask('मेरे आइडिया की कमियां बताओ'),'deep_reasoning');
  assert.equal(detectBixuTask('मेरी PPT बना दो'),'pdf_content');
});

test('ordinary English wording is not misclassified as Hinglish',()=>{
  assert.equal(detectBixuLanguage('Please do me a favour and explain this'),'english');
});
