// G7: every number has its own pattern and numeral, not just a colour.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PATTERNS, numberCard, modCard, actionCard, patternDefs, MAX_NUMBER } from '../app/src/art.js';

test('G7 numbers 1 to 12 each have their own pattern and numeral', () => {
  assert.ok(MAX_NUMBER >= 12);
  const shapes = new Set();
  for (let n = 1; n <= 12; n++) {
    const svg = numberCard(n);
    assert.match(svg, new RegExp('>' + n + '</text>'), 'numeral ' + n);
    assert.ok(svg.includes('url(#pat-' + n + ')'), 'pattern ' + n);
    const body = PATTERNS[n].replace(/#[0-9a-fA-F]{3,8}|var\(--[^)]+\)|currentColor|rgba?\([^)]*\)/g, 'C').replace(/\s+/g, '');
    assert.ok(!shapes.has(body), 'pattern ' + n + ' looks the same as another once colour is removed');
    shapes.add(body);
    assert.ok(patternDefs().includes('id="pat-' + n + '"'));
  }
  assert.equal(shapes.size, 12);
});

test('G7 other cards carry a word as well as a symbol', () => {
  for (const s of [modCard('add', 2), modCard('add', 6), modCard('x2'), actionCard('lock'), actionCard('triple'), actionCard('shield')]) assert.match(s, /<svg/);
  assert.match(actionCard('lock'), />LOCK</);
  assert.match(actionCard('triple'), />TRIPLE</);
  assert.match(actionCard('shield'), />SHIELD</);
  assert.match(modCard('x2'), />x2</);
});
