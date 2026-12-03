const test = require('node:test');
const assert = require('node:assert/strict');
const { cards, majors, minors, drawCards } = require('../src/services/tarot');

test('tarot catalog contains 78 unique cards', () => {
  assert.equal(cards.length, 78);
  assert.equal(majors.length, 22);
  assert.equal(minors.length, 56);
  assert.equal(new Set(cards.map((card) => card.code)).size, 78);
  assert.ok(cards.every((card) => card.imageUrl.endsWith(`/${card.code}.jpg`)));
  assert.ok(cards.every((card) => card.name && card.upright && card.reversed));
});

test('three-card draw has no duplicates and deterministic reversed meanings', () => {
  const draw = drawCards(3, (max) => max === 100 ? 0 : max - 1);
  assert.equal(draw.length, 3);
  assert.equal(new Set(draw.map((card) => card.code)).size, 3);
  for (const card of draw) {
    assert.equal(card.reversed, true);
    assert.notEqual(card.meaning, card.upright);
  }
});
