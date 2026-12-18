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

test('every payment rings the till, and a tip effect follows only when a tip was left', () => {
  const tipped = payParty(100);
  assert.ok(tipped.stats.tips > 0);
  assert.deepEqual(tipped.effects, [{ type: 'pay' }, { type: 'tip' }]);

  const noTip = payParty(0);
  assert.equal(noTip.stats.tips, 0);
  assert.deepEqual(noTip.effects, [{ type: 'pay' }]);
});

test('taking an order sounds the horn once', () => {
  const game = new Game();
  const table = game.tables[1];
  table.party = { id: 3, size: 2, types: ['beer', 'coffee'], items: [], bill: 0, s: 100 };
  table.state = 'order';
  game.complete({ type: 'order', id: table.id, party: 3 });
  assert.equal(table.state, 'waiting');
  assert.deepEqual(game.effects, [{ type: 'order' }]);
  // The same order cannot be taken twice.
  game.complete({ type: 'order', id: table.id, party: 3 });
  assert.equal(game.effects.length, 1);
});

test('clearing a table clinks only when dishes were really taken', () => {
  const game = new Game();
  const table = game.tables[2];
  table.state = 'dirty';
  table.dirty = 2;
  // A tray with an order on it cannot take dishes: nothing is cleared and nothing sounds.
  game.v.tray = [{ id: 1, party: 9 }];
  game.complete({ type: 'clean', id: table.id });
  assert.equal(table.dirty, 2);
  assert.deepEqual(game.effects, []);

  game.v.tray = [];
  game.complete({ type: 'clean', id: table.id });
  assert.equal(table.state, 'free');
  assert.equal(game.v.dirty, 2);
  assert.deepEqual(game.effects, [{ type: 'clear' }]);
});
