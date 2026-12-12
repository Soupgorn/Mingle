import assert from 'node:assert/strict';
import test from 'node:test';
import { fallbackTopics } from '../../src/lib/server/icebreaker/fallback.ts';
import { validateQuestion } from '../../src/lib/server/icebreaker/openrouter.ts';

const appInterests = ['music', 'movies', 'games', 'sports', 'food', 'travel', 'tech', 'art'];

test('has validated Thai fallback questions and follow-ups for every app interest', () => {
  for (const interest of appInterests) {
    const topics = fallbackTopics([interest]);
    assert.equal(topics.length, 2, interest);
    assert.ok(topics.every(topic => validateQuestion(topic.text)), interest);
    assert.ok(topics.every(topic => topic.followUps.length >= 3 && topic.followUps.length <= 5), interest);
    assert.ok(topics.every(topic => topic.followUps.every(value => validateQuestion(value))), interest);
  }
});

test('uses the default questions when interests are empty or unknown', () => {
  assert.deepEqual(fallbackTopics([]).map(topic => topic.text), fallbackTopics(['unknown']).map(topic => topic.text));
});

test('selects questions in interest order and then fills from defaults', () => {
  const topics = fallbackTopics(['food', 'music']);
  assert.equal(topics[0].text, fallbackTopics(['food'])[0].text);
  assert.equal(topics[1].text, fallbackTopics(['music'])[0].text);
});

test('avoids previously used fallback questions before reusing any', () => {
  const first = fallbackTopics(['games']);
  const next = fallbackTopics(['games'], [first[0].text]);
  assert.equal(next.length, 2);
  assert.ok(next.every(topic => topic.text !== first[0].text));
});
