import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levelFor, xpForLevel, RANKS, DOMAINS } from '../server/progress.js';

test('level curve: thresholds are increasing and levelFor inverts xpForLevel', () => {
  assert.equal(levelFor(0), 1);
  assert.equal(levelFor(149), 1);
  assert.equal(levelFor(150), 2);
  for (let l = 1; l < 10; l++) {
    assert.ok(xpForLevel(l + 1) > xpForLevel(l));
    assert.equal(levelFor(xpForLevel(l)), l);
  }
  assert.equal(RANKS.length, 8);
});

test('domain classifier recognises HM topics', () => {
  const match = (text) => DOMAINS.filter((d) => d.re.test(text)).map((d) => d.id);
  assert.deepEqual(match('Shell thickness of a surface penstock per IS 11639'), ['penstocks']);
  assert.ok(match('trash rack vibration at the PSP intake').includes('trashracks'));
  assert.ok(match('trash rack vibration at the PSP intake').includes('psp'));
  assert.ok(match('rope drum hoist for the radial gate').includes('hoists'));
});
