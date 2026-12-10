import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../engine.js';

function payParty(patience) {
  const game = new Game();
  const table = game.tables[0];
  table.party = { id: 7, size: 2, types: ['coffee'], bill: 55, s: patience };
  table.state = 'pay';
  game.complete({ type: 'pay', id: table.id, party: 7 });
  return game;
}

test('emits a tip effect only when payment actually awards a tip', () => {
  const tipped = payParty(100);
  assert.ok(tipped.stats.tips > 0);
  assert.deepEqual(tipped.effects, [{ type: 'tip' }]);

  const noTip = payParty(0);
  assert.equal(noTip.stats.tips, 0);
  assert.deepEqual(noTip.effects, []);
});
