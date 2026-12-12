import assert from 'node:assert/strict';
import test from 'node:test';
import { generateTopics, validateQuestion } from '../../src/lib/server/icebreaker/openrouter.ts';

const context = {
  scene: 'cafe',
  interests: ['music'],
  messages: [
    { from: 'A', text: 'ชอบฟังเพลงตอนอ่านหนังสือ' },
    { from: 'You', text: 'ช่วงนี้ชอบเพลงช้า' },
  ],
};

const validTopics = [
  {
    text: 'ช่วงนี้ฟังเพลงไหนบ่อย?',
    followUps: ['ชอบเพลงไหนที่สุด?', 'ฟังตอนทำอะไร?', 'อยากฟังแนวไหน?', 'มีเพลงโปรดไหม?', 'ฟังกับใครบ่อย?'],
  },
  {
    text: 'อ่านหนังสือชอบเปิดเพลงไหม?',
    followUps: ['ชอบอ่านเรื่องอะไร?', 'อ่านเวลาไหนบ่อย?', 'มีเล่มโปรดไหม?', 'อยากอ่านเล่มไหน?', 'ชอบอ่านที่ไหน?'],
  },
];

function response(content, status = 200, finishReason = 'stop') {
  return new Response(JSON.stringify({
    choices: [{ finish_reason: finishReason, message: { content } }],
  }), { status, headers: { 'content-type': 'application/json' } });
}

test('sends structured recent context with reasoning disabled and returns two topics', async t => {
  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (_url, options) => {
    request = JSON.parse(options.body);
    assert.ok(options.signal instanceof AbortSignal);
    return response(JSON.stringify({ topics: validTopics }));
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const result = await generateTopics('test-key', context, [], ['Fern', 'Mochi']);

  assert.equal(result.source, 'model');
  assert.deepEqual(result.topics, validTopics);
  assert.deepEqual(request.reasoning, { enabled: false });
  assert.deepEqual(JSON.parse(request.messages[1].content), context);
  assert.equal(request.messages[0].content.includes('Mochi'), false);
});

test('parses fenced JSON, drops invalid items, and keeps the first two valid topics', async t => {
  const originalFetch = globalThis.fetch;
  const topics = [
    ...validTopics.slice(0, 1),
    { text: 'Mochi ชอบเพลงอะไร?', followUps: validTopics[0].followUps },
    { text: 'อ่านหนังสือชอบเปิดเพลงไหม?', followUps: validTopics[1].followUps },
    { text: 'มีเพลงไหนอยากแนะนำ?', followUps: validTopics[0].followUps },
  ];
  globalThis.fetch = async () => response('คำถามจากบริบท\n```json\n' + JSON.stringify({ topics }) + '\n```');
  t.after(() => { globalThis.fetch = originalFetch; });

  const result = await generateTopics('test-key', context, [], ['Mochi']);

  assert.equal(result.source, 'model');
  assert.deepEqual(result.topics.map(topic => topic.text), [validTopics[0].text, validTopics[1].text]);
});

test('retries one invalid model response and then returns validated topics', async t => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return calls === 1 ? response('not JSON') : response(JSON.stringify({ topics: validTopics }));
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const result = await generateTopics('test-key', context, [], []);

  assert.equal(calls, 2);
  assert.equal(result.source, 'model');
});

test('retries HTTP 408 once and accepts the second response', async t => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return calls === 1 ? response('', 408) : response(JSON.stringify({ topics: validTopics }));
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const result = await generateTopics('test-key', context, [], []);

  assert.equal(calls, 2);
  assert.equal(result.source, 'model');
});

test('falls back when the model returns only one valid topic', async t => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return response(JSON.stringify({ topics: [validTopics[0]] }));
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const result = await generateTopics('test-key', context, [], []);

  assert.equal(calls, 2);
  assert.equal(result.source, 'fallback');
  assert.equal(result.topics.length, 2);
});

test('does not retry an unauthorized provider response and returns fallback topics', async t => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return response('', 401); };
  t.after(() => { globalThis.fetch = originalFetch; });

  const result = await generateTopics('test-key', context, [], []);

  assert.equal(calls, 1);
  assert.equal(result.source, 'fallback');
  assert.equal(result.topics.length, 2);
});

test('uses curated fallback topics when no API key is configured', async () => {
  const result = await generateTopics(undefined, { ...context, interests: ['games'] }, [], []);
  assert.equal(result.source, 'fallback');
  assert.equal(result.topics.length, 2);
});

test('accepts natural Thai question forms from the supplied spec', () => {
  for (const value of [
    'รสชาติข้างในเป็นไง',
    'อ่านถึงขั้นไรแล้ว',
    'ชอบแบบเฉยๆ หรือใส่ของตกแต่ง',
    'วันนี้อยากได้กำลังใจเรื่องไหน?',
  ]) assert.equal(validateQuestion(value), true, value);
});

test('rejects invalid tone, pronouns, names, contacts, and statements', () => {
  for (const value of [
    'ไหม้ไปเยอะป่ะ',
    'อยากไปค้นหาตอนต่อไหม',
    'ท่านชอบเพลงอะไร?',
    'ของโปรดที่ร้านนี้',
    'ติดต่อที่ example@gmail.com ดีไหม?',
  ]) assert.equal(validateQuestion(value, ['Mochi']), false, value);
  assert.equal(validateQuestion('Mochi ชอบเพลงอะไร?', ['Mochi']), false);
});

test('tidies formal particles before validating a question', () => {
  assert.equal(validateQuestion('ชอบเพลงไหนครับ/ค่ะ?'), true);
});
