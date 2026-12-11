import assert from 'node:assert/strict';
import test from 'node:test';
import { mockDeck } from '../../src/lib/server/icebreaker/deck.ts';

test('provides four distinct fallback cards, excluding topics already used in the room', () => {
  const firstDeck = mockDeck('beach', []);
  const secondDeck = mockDeck('beach', [firstDeck[0].text]);
  assert.equal(secondDeck.length, 4);
  assert.equal(new Set(secondDeck.map(card => card.text)).size, 4);
  assert.ok(secondDeck.every(card => card.source === 'mock' && card.text !== firstDeck[0].text));
});
