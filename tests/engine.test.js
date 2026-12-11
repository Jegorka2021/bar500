import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, MENU, TABLES, STATIONS, START, pathfind, walkable } from '../engine.js';
import { romanPanicCell, PANIC_DELAY } from '../animations.js';

const run = (game, seconds) => { for (let i = 0; i < seconds * 60; i++) game.tick(1 / 60); };
const item = (id, state, extra = {}) => ({ id, type: 'beer', state, party: 1, table: 1, left: 0, accepted: 0, ...extra });

test('every table and station can be reached from every other stop', () => {
    const stops = [START, STATIONS.pass, STATIONS.sink, ...TABLES.map(t => ({ x: t.ax, y: t.ay }))];
    for (const from of stops) for (const to of stops) {
        const path = pathfind(from, to);
        assert.ok(path.length, `no path ${JSON.stringify(from)} → ${JSON.stringify(to)}`);
        assert.deepEqual(path.at(-1), { x: to.x, y: to.y });
        assert.ok(path.every(p => walkable(p.x, p.y)));
    }
});

test('dirty dishes are washed only after the washing action finishes', () => {
    const game = new Game();
    game.v.dirty = 2;
    game.go('sink');
    while (!game.v.action) game.tick(1 / 60);
    assert.equal(game.v.action.type, 'wash');
    assert.equal(game.v.dirty, 2);
    run(game, 1.3);
    assert.equal(game.v.dirty, 0);
    assert.equal(game.v.action, null);
});

test('the barman panics ten seconds after the order is taken and until it is picked up', () => {
    const game = new Game();
    game.items.push(item(99, 'queued', { left: 7 }));
    run(game, PANIC_DELAY - .1);
    assert.equal(romanPanicCell(game.romanDelay()), -1, 'calm for the first ten seconds');
    run(game, .3);
    assert.ok(romanPanicCell(game.romanDelay()) >= 0);
    run(game, 2);
    assert.equal(game.items[0].state, 'ready');
    assert.ok(romanPanicCell(game.romanDelay()) >= 0, 'still panics until the order is picked up');
    game.panel = true;
    game.load(99);
    assert.equal(romanPanicCell(game.romanDelay()), -1);
    game.unload(99);
    assert.equal(romanPanicCell(game.romanDelay()), -1, 'a returned item starts a new wait');
});

test('the counter shows five ready items while hidden ones stay ready, and the tray holds three', () => {
    const game = new Game();
    for (let id = 1; id <= 7; id++) game.items.push(item(id, 'ready'));
    assert.deepEqual(game.counter().map(i => i.id), [1, 2, 3, 4, 5]);
    assert.equal(game.items.filter(i => i.state === 'ready').length, 7);
    game.panel = true;
    for (let id = 1; id <= 4; id++) game.load(id);
    assert.deepEqual(game.v.tray.map(i => i.id), [1, 2, 3]);
    assert.deepEqual(game.counter().map(i => i.id), [4, 5, 6, 7]);
});

test('a paused shift does not change time, position or orders', () => {
    const game = new Game();
    run(game, 6);
    game.go('table', 1);
    run(game, .2);
    game.paused = true;
    const before = structuredClone({ time: game.time, v: game.v, tables: game.tables });
    run(game, 5);
    assert.deepEqual({ time: game.time, v: game.v, tables: game.tables }, before);
});
