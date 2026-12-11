import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../engine.js';
import { romanPanicCell, PANIC_DELAY } from '../animations.js';
import { hitTable, hitStation } from '../render.js';
import { HALL } from '../viewport.js';

const run = (game, seconds) => { for (let i = 0; i < seconds * 60; i++) game.tick(1 / 60); };
const until = (game, done) => { for (let i = 0; i < 60 * 60 && !done(); i++) game.tick(1 / 60); assert.ok(done()); };
const item = (id, state, extra = {}) => ({ id, type: 'beer', state, party: 1, table: 1, left: 0, accepted: 0, ...extra });
const panics = game => romanPanicCell(game.romanDelay()) >= 0;
function dirtyTable(game, id, dishes = 2) { Object.assign(game.tables[id - 1], { state: 'dirty', dirty: dishes, party: null }); }

test('an order picked up before the delay never makes the barman panic', () => {
    const game = new Game();
    game.items.push(item(1, 'queued', { left: 2 }));
    run(game, 3);
    assert.equal(game.items[0].state, 'ready');
    game.panel = true;
    game.load(1);
    run(game, PANIC_DELAY + 5);
    assert.equal(panics(game), false);
});

test('every order has its own clock: finishing one keeps the panic of another', () => {
    const game = new Game();
    game.items.push(item(1, 'queued', { left: 1 }));
    run(game, PANIC_DELAY - 2);
    game.items.push(item(2, 'queued', { left: 1, accepted: game.time, party: 2 }));
    run(game, 2.5);
    assert.equal(panics(game), true, 'the first order is half a second past the delay');
    game.panel = true;
    game.load(1);
    assert.equal(panics(game), false, 'the second order is only 2.5 s old');
    run(game, PANIC_DELAY - 2);
    assert.equal(panics(game), true, 'now the second one is late too');
    game.panel = true;
    game.load(2);
    assert.equal(panics(game), false, 'nothing open, nothing to panic about');
    run(game, 20);
    assert.equal(panics(game), false);
});

test('the pass closes by itself when the tray is full or nothing ready is left, and reopens on demand', () => {
    const game = new Game();
    for (let id = 1; id <= 4; id++) game.items.push(item(id, 'ready'));
    game.panel = true;
    game.load(1);
    game.load(2);
    assert.equal(game.panel, true, 'more can be taken');
    game.load(3);
    assert.equal(game.panel, false, 'tray full');

    const single = new Game();
    single.items.push(item(1, 'ready'), item(2, 'preparing', { left: 5 }));
    single.panel = true;
    single.load(1);
    assert.equal(single.panel, false, 'nothing else is ready');
    single.go('pass');
    until(single, () => single.panel);
    single.go('table', 1);
    assert.equal(single.panel, false, 'walking away always closes it');
});

test('the dishwasher calls from the first cleared plate until all dishes are handed over', () => {
    const game = new Game(false, { balance: { arrivalIntervalMin: 9999, arrivalIntervalMax: 9999 } });
    game.tick(1 / 60);
    game.tables[0].party = null; game.tables[0].state = 'free'; game.queue = [];
    run(game, 2);
    assert.equal(game.sink.calling, false, 'idle while Vašek carries nothing');
    dirtyTable(game, 3, 1);
    dirtyTable(game, 4, 2);
    game.go('table', 3);
    until(game, () => game.v.action?.type === 'clean');
    game.tick(1 / 60);
    assert.equal(game.sink.calling, true, 'starts as he begins to clear the table');
    const since = game.sink.since;
    until(game, () => game.v.dirty === 1);
    game.go('table', 4);
    until(game, () => game.v.dirty === 3);
    assert.equal(game.sink.calling, true);
    assert.equal(game.sink.since, since, 'a second table does not restart the call');
    game.go('sink');
    until(game, () => game.v.action?.type === 'wash');
    assert.equal(game.sink.calling, true, 'still calling while he hands the plates over');
    until(game, () => !game.v.dirty);
    game.tick(1 / 60);
    assert.equal(game.sink.calling, false);
    game.go('sink');
    run(game, 3);
    assert.equal(game.sink.calling, false, 'coming with empty hands does not start it');
});

test('no point of the hall belongs to a table and a station, or to two tables', () => {
    const states = [{ state: 'free', party: null }, { state: 'order', party: { id: 1 } }, { state: 'dirty', party: null }];
    for (const mode of states) {
        const tables = [1, 2, 3, 4].map(id => ({ id, ...mode }));
        for (let y = 0; y <= HALL.height; y += 2) for (let x = 0; x <= HALL.width; x += 2) {
            const hits = tables.filter(t => hitTable(t, x, y)).length + (hitStation(x, y) ? 1 : 0);
            assert.ok(hits <= 1, `(${x}, ${y}) answers ${hits} times with tables ${mode.state}`);
        }
    }
});

test('table 1 and the sink are apart: the door with its window is the sink, the table and its guests are table 1', () => {
    const occupied = { id: 1, state: 'order', party: { id: 1 } };
    for (const [x, y] of [[565, 356], [565, 270], [563, 420], [520, 300], [640, 430]]) {
        assert.equal(hitStation(x, y), 'sink', `sink at ${x}, ${y}`);
        assert.equal(hitTable(occupied, x, y), false);
    }
    for (const [x, y] of [[470, 560], [392, 480], [530, 480], [398, 406], [600, 560], [360, 560], [610, 480]]) {
        assert.equal(hitTable(occupied, x, y), true, `table at ${x}, ${y}`);
        assert.equal(hitStation(x, y), null);
    }
    assert.equal(hitStation(1000, 400), 'pass');
});
