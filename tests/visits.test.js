import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, MENU } from '../engine.js';
import { BALANCE } from '../config.js';
import { seeded, botStep, playShift } from './helpers/bot.js';

const SHIFT = BALANCE.shiftSeconds;
const run = (game, seconds) => { for (let i = 0; i < seconds * 60; i++) game.tick(1 / 60); };
// One party only: after the first arrival nobody else comes.
const single = (seed, balance = {}) => new Game(false, { random: seeded(seed), balance: { arrivalIntervalMin: 9999, arrivalIntervalMax: 9999, lastCallSeconds: 0, ...balance } });
// Lets the bot play until the condition holds.
function playUntil(game, done, onTick = () => { }) {
    for (let i = 0; i < 60 * 600 && game.phase === 'playing' && !done(game); i++) { botStep(game); game.tick(1 / 60); onTick(game); }
    assert.ok(done(game), 'condition reached before the shift ended');
}

test('the balance holds the values the game was designed around', () => {
    assert.equal(BALANCE.targetTables, 8);
    assert.deepEqual([BALANCE.guestsMin, BALANCE.guestsMax], [2, 3]);
    assert.deepEqual([BALANCE.ordersMin, BALANCE.ordersMax], [1, 3]);
    assert.equal(BALANCE.panicDelayMs, 10000);
});

test('every table seats two or three guests, never one and never more than it holds', () => {
    const sizes = new Set();
    for (let seed = 1; seed <= 6; seed++) {
        const game = new Game(false, { random: seeded(seed) });
        game.tables[2].seats = 2;
        playShift(game, g => { for (const t of g.tables) if (t.party) { sizes.add(t.party.size); assert.ok(t.party.size >= 2 && t.party.size <= t.seats); } });
    }
    assert.deepEqual([...sizes].sort(), [2, 3]);
});

test('a party that orders three rounds is one served table, three orders and one bill', () => {
    const game = single(3, { secondOrderChance: 1, thirdOrderChance: 1 });
    const seen = new Set(), states = new Set();
    playUntil(game, g => g.stats.served === 1, g => {
        const t = g.tables.find(t => t.party);
        if (!t) return;
        states.add(t.state);
        seen.add(t.party.id);
        // A new round is asked for only when the previous one is on the table.
        if (t.state === 'order' || t.state === 'linger') assert.ok(g.items.every(i => i.state === 'delivered'));
        const open = g.items.filter(i => !['delivered', 'cancelled'].includes(i.state));
        assert.ok(open.length <= BALANCE.orderItemsMax, 'never two orders at once');
    });
    assert.equal(seen.size, 1, 'the same guests stay for all rounds');
    assert.ok(states.has('linger'), 'they sit a while between rounds');
    assert.equal(game.stats.orders, 3);
    assert.equal(game.stats.served, 1);
    assert.equal(game.stats.items, game.items.length);
    assert.equal(game.stats.revenue, game.items.reduce((sum, i) => sum + MENU[i.type].price, 0));
    // After the bill the table is dirty, then free for the next party.
    playUntil(game, g => g.tables.every(t => t.state === 'free') && !g.v.dirty);
    assert.equal(game.stats.served, 1);
});

test('a party that planned a single order pays after it and never reorders', () => {
    const game = single(5, { secondOrderChance: 0 });
    playUntil(game, g => g.stats.served === 1, g => assert.ok(g.tables.every(t => t.state !== 'linger')));
    assert.equal(game.stats.orders, 1);
});

test('later rounds are mostly drinks', () => {
    const game = new Game(false, { random: seeded(11) });
    let drinks = 0, all = 0;
    for (let n = 0; n < 300; n++) {
        const types = game.compose({ size: 3, round: 1 + n % 2, ate: n % 3 > 0 });
        all += types.length;
        drinks += types.filter(k => k !== 'burger').length;
        assert.ok(types.length >= 1 && types.length <= 3);
    }
    assert.ok(drinks / all > .9);
});

test('guests waiting at the door make repeat orders less likely, and so does falling behind the target', () => {
    const game = new Game();
    assert.equal(game.reorderFactor(), 1);
    game.queue.push(game.party());
    assert.equal(game.reorderFactor(), BALANCE.reorderWhenQueue);
    game.queue = [];
    game.time = 400;
    assert.equal(game.reorderFactor(), BALANCE.reorderWhenBehind, 'nothing served by second 400');
    game.stats.served = 8;
    assert.equal(game.reorderFactor(), 1);
});

test('guests who give up on a repeat order pay for what they had instead of walking out', () => {
    const game = single(3, { secondOrderChance: 1 });
    playUntil(game, g => g.tables.some(t => t.state === 'order' && t.party.round === 1));
    const table = game.tables.find(t => t.party), bill = table.party.bill;
    assert.ok(bill > 0);
    run(game, 70);
    assert.equal(table.state, 'pay');
    assert.equal(game.stats.lost, 0);
    playUntil(game, g => g.stats.served === 1);
    assert.equal(game.stats.revenue, bill);
    assert.equal(game.stats.tips, 0);
});

test('new guests still arrive in the last minute, and stop only when no round could be finished', () => {
    const late = new Game(false, { random: seeded(2) });
    late.time = SHIFT - 55;
    late.tick(1 / 60);
    assert.equal(late.closed, false);
    assert.ok(late.tables.some(t => t.state === 'choosing'), 'a party is seated 55 seconds before closing');

    const tooLate = new Game(false, { random: seeded(2) });
    tooLate.time = SHIFT - 20;
    tooLate.tick(1 / 60);
    assert.equal(tooLate.closed, true);
    assert.ok(tooLate.tables.every(t => t.state === 'free') && !tooLate.queue.length);
    assert.equal(tooLate.stats.lost, 0, 'guests turned away at closing are not held against the waiter');
});

test('late orders shrink to what can still be finished, and none is offered without time', () => {
    const game = new Game(false, { random: seeded(4) });
    const party = { size: 3, round: 0, ate: false };
    game.time = 300;
    const early = new Set();
    for (let n = 0; n < 60; n++) for (const k of game.compose(party)) early.add(k);
    assert.ok(early.has('burger'));
    game.time = SHIFT - 40;
    for (let n = 0; n < 60; n++) assert.deepEqual(game.compose(party), ['beer', 'beer', 'beer'], 'only the quickest round is left');
    game.time = SHIFT - 34;
    assert.deepEqual(game.compose({ size: 2, round: 1, ate: true }), ['beer'], 'one quick drink still fits');
    game.time = SHIFT - 15;
    assert.equal(game.compose({ size: 2, round: 1, ate: true }), null);
    assert.equal(game.compose(party), null);
});

test('a busy bar postpones late orders', () => {
    const game = new Game(false, { random: seeded(4) });
    game.time = SHIFT - 60;
    const calm = game.estimate(['beer', 'beer']);
    game.items.push({ id: 1, type: 'coffee', state: 'queued', left: 7, accepted: 0 }, { id: 2, type: 'coffee', state: 'queued', left: 7, accepted: 0 });
    assert.equal(game.estimate(['beer', 'beer']), calm + 14);
    assert.equal(game.estimate(['beer', 'beer'], true), calm);
});

test('eight tables are within reach of a careful but unhurried waiter, to the very end of the shift', () => {
    for (let seed = 1; seed <= 5; seed++) {
        const game = new Game(false, { random: seeded(seed) });
        let lastSeated = 0, idleAtEnd = 0;
        const result = playShift(game, (g, did) => {
            for (const t of g.tables) if (t.state === 'choosing') lastSeated = Math.max(lastSeated, t.party.since);
            if (did === 'idle' && g.time > SHIFT - 60) idleAtEnd += 1 / 60;
        }, { think: 3 });
        assert.ok(result.served >= 8, `seed ${seed}: served ${result.served}`);
        assert.equal(result.target, 8);
        assert.ok(result.orders > result.served, 'repeat orders are counted apart from tables');
        assert.ok(lastSeated > SHIFT - 100, `seed ${seed}: last party seated at ${lastSeated.toFixed(0)} s`);
        assert.ok(idleAtEnd < 25, `seed ${seed}: idle for ${idleAtEnd.toFixed(0)} s of the last minute`);
        assert.ok(result.stars >= 1);
    }
});

test('a finished shift is frozen and a new one starts clean', () => {
    const game = new Game(false, { random: seeded(7) });
    playShift(game);
    assert.equal(game.phase, 'result');
    assert.equal(game.sink.calling, false);
    assert.equal(game.panel, false);
    const before = JSON.stringify({ time: game.time, stats: game.stats, tables: game.tables, items: game.items, queue: game.queue });
    run(game, 30);
    game.go('table', 1);
    game.load(1);
    assert.equal(JSON.stringify({ time: game.time, stats: game.stats, tables: game.tables, items: game.items, queue: game.queue }), before);

    const next = new Game(false, { random: seeded(7) });
    assert.deepEqual(next.stats, { served: 0, tips: 0, revenue: 0, lost: 0, orders: 0, items: 0 });
    assert.ok(!next.items.length && !next.queue.length && next.tables.every(t => t.state === 'free'));
    run(next, 1);
    assert.equal(next.tables.filter(t => t.party).length, 1, 'only its own first party is there');
});
