import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../engine.js';
import { BALANCE } from '../config.js';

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

test('guests wave at the waiter only after half of their wait for him is over', () => {
  const game = new Game();
  const table = game.tables[0];
  table.party = { id: 5, size: 2, types: ['beer', 'beer'], items: [], bill: 0, s: 100, since: 0 };
  table.state = 'order';
  // a fresh party waits 10 s in peace and then loses its mood in 50 s: 60 s in all, half of it is 30 s
  const whole = BALANCE.patienceGrace + 100 / BALANCE.moodDropPerSecond;
  assert.equal(whole, 60);
  assert.equal(game.waitShare(table), 0);
  assert.equal(game.waving(table), false, 'they have only just asked');
  let wavedAt = null, leftAt = null;
  for (let step = 0; step < 80 * 60 && leftAt === null; step++) {
    game.visit(table, 1 / 60); game.time += 1 / 60;
    if (!table.party || table.state !== 'order') { leftAt = game.time; break; }
    const share = game.waitShare(table);
    assert.ok(Math.abs(share - game.time / whole) < .01, `the share follows the clock (${game.time.toFixed(1)} s: ${share.toFixed(3)})`);
    if (wavedAt === null && game.waving(table)) wavedAt = game.time;
  }
  assert.ok(Math.abs(wavedAt - whole / 2) < .2, `they start waving at half time (${wavedAt} s)`);
  assert.ok(Math.abs(leftAt - whole) < .2, `and leave when the wait is over (${leftAt} s)`);
});

test('a party in a worse mood waits less and waves sooner; other states never wave', () => {
  const game = new Game();
  const table = game.tables[1];
  table.party = { id: 6, size: 3, types: [], items: [], bill: 120, s: 40, since: 0 };
  table.state = 'pay';
  // 10 s of grace + 20 s of mood = 30 s in all; the mood as the clock leaves it after 14 s and after 15.1 s
  game.time = 14; table.party.s = 40 - (14 - BALANCE.patienceGrace) * BALANCE.moodDropPerSecond;
  assert.ok(Math.abs(game.waitShare(table) - 14 / 30) < 1e-9);
  assert.equal(game.waving(table), false);
  game.time = 15.1; table.party.s = 40 - (15.1 - BALANCE.patienceGrace) * BALANCE.moodDropPerSecond;
  assert.equal(game.waving(table), true);
  for (const state of ['choosing', 'waiting', 'eating', 'linger', 'dirty', 'free']) { table.state = state; assert.equal(game.waitShare(table), 0, state); assert.equal(game.waving(table), false, state); }
  table.state = 'free'; table.party = null;
  assert.equal(game.waving(table), false, 'an empty table');
});

test('the kitchen and the bar announce every item that gets ready, once', () => {
  const game = new Game();
  game.nextArrival = Infinity;
  const item = (id, type, left) => ({ id, type, party: 1, table: 1, left, state: 'queued', accepted: 0 });
  game.items.push(item(1, 'burger', .5), item(2, 'beer', .2), item(3, 'burger', .3));
  const heard = [];
  for (let step = 0; step < 120; step++) { game.tick(1 / 60); heard.push(...game.effects.splice(0).map(e => `${game.time.toFixed(2)} ${e.type} ${e.station}`)); }
  assert.deepEqual(heard.map(h => h.split(' ').slice(1).join(' ')), ['ready bar', 'ready kitchen', 'ready kitchen'], 'the beer first, then the two burgers one after the other');
  assert.ok(game.items.every(i => i.state === 'ready'));
});
