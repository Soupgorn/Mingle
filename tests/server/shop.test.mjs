import assert from 'node:assert/strict';
import test from 'node:test';
import { purchaseSummary, sceneKey, shopCards } from '../../src/lib/shop-catalog.ts';

const item = (id, overrides = {}) => ({
  id,
  slot: 'head',
  name: id,
  price_coins: 0,
  owned: false,
  equipped: false,
  ...overrides,
});

test('purchaseSummary subtracts price from balance and flags shortfall', () => {
  assert.deepEqual(purchaseSummary(150, 1250), { after: 1100, enough: true });
  assert.deepEqual(purchaseSummary(300, 200), { after: -100, enough: false });
  assert.deepEqual(purchaseSummary(150, 150), { after: 0, enough: true });
});

test('sceneKey maps scene item ids to home scene keys', () => {
  assert.equal(sceneKey('scene-living-room'), 'living-room');
  assert.equal(sceneKey('scene-cafe'), 'cafe');
  assert.equal(sceneKey('hat-beanie'), null);
});

test('head tab keeps catalog order, drops unknown server items and owned free items are shown', () => {
  const items = [
    item('hat-beanie', { price_coins: 150, owned: false }),
    item('scarf-red', { price_coins: 0, owned: true }),
    item('hat-1', { price_coins: 0, owned: true }),
    item('outfit-cloud', { price_coins: 0, owned: false }),
  ];
  const cards = shopCards('head', items, 'living-room');
  assert.deepEqual(cards.map(card => card.id), ['scarf-red', 'hat-beanie']);
  const beanie = cards.find(card => card.id === 'hat-beanie');
  assert.equal(beanie.price, 150);
  assert.equal(beanie.owned, false);
});

test('an owned coin item keeps owned true and its price comes from the server', () => {
  const cards = shopCards('head', [item('flower-clip', { price_coins: 80, owned: true })], 'living-room');
  assert.equal(cards.length, 1);
  assert.equal(cards[0].owned, true);
  assert.equal(cards[0].price, 80);
});

test('scene tab adds coming-soon scenes after the sellable ones', () => {
  const cards = shopCards('scene', [item('scene-cafe', { slot: 'scene', price_coins: 300, owned: false })], 'cafe');
  assert.deepEqual(cards.map(card => card.id), [
    'scene-cafe',
    'scene-garden',
    'scene-attic',
    'scene-seaside',
    'scene-library',
  ]);
  const cafe = cards.find(card => card.id === 'scene-cafe');
  assert.equal(cafe.equipped, true);
  const garden = cards.find(card => card.id === 'scene-garden');
  assert.equal(garden.comingSoon, true);
  assert.equal(garden.price, 250);
});

test('living room scene is always owned and equipped when applied', () => {
  const items = [
    item('scene-living-room', { slot: 'scene', price_coins: 0, owned: false }),
    item('scene-cafe', { slot: 'scene', price_coins: 300, owned: false }),
  ];
  const cards = shopCards('scene', items, 'living-room');
  const livingRoom = cards.find(card => card.id === 'scene-living-room');
  assert.equal(livingRoom.owned, true);
  assert.equal(livingRoom.equipped, true);
});

test('top, bottom and shoes tabs are empty', () => {
  const items = [item('hat-beanie', { price_coins: 150 })];
  assert.deepEqual(shopCards('top', items, 'living-room'), []);
  assert.deepEqual(shopCards('bottom', items, 'living-room'), []);
  assert.deepEqual(shopCards('shoes', items, 'living-room'), []);
});
