// A plain, attentive waiter and a repeatable random source for the shift tests.
export function seeded(seed) {
    let a = seed >>> 0;
    return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Decides what Vašek does next whenever he stands free; never looks ahead further than a player would.
export function botStep(game) {
    const v = game.v;
    if (v.action || v.target || v.path.length) return 'busy';
    if (game.panel) {
        // Fill the tray with ready items, the table already on the tray first.
        const ready = game.items.filter(i => i.state === 'ready');
        const pick = ready.find(i => v.tray.some(j => j.party === i.party)) || ready[0];
        if (pick && v.tray.length < 3) { game.load(pick.id); return 'load'; }
        game.panel = false;
    }
    const waiting = id => game.tables[id - 1].state === 'waiting';
    const carried = v.tray.find(i => waiting(i.table));
    if (carried) { game.go('table', carried.table); return 'deliver'; }
    if (v.dirty >= 3 || (v.dirty && !game.tables.some(t => t.state === 'dirty'))) { game.go('sink'); return 'wash'; }
    const state = s => game.tables.find(t => t.state === s);
    const pay = state('pay'), order = state('order'), dirty = state('dirty');
    if (pay) { game.go('table', pay.id); return 'pay'; }
    if (order) { game.go('table', order.id); return 'order'; }
    if (!v.dirty && v.tray.length < 3 && game.items.some(i => i.state === 'ready')) { game.go('pass'); return 'pass'; }
    if (dirty && !v.tray.length) { game.go('table', dirty.id); return 'clean'; }
    if (v.dirty) { game.go('sink'); return 'wash'; }
    return 'idle';
}

// Plays a whole shift; onTick sees the game after every step.
// think = seconds the waiter hesitates before each new errand (0 = a perfect player).
export function playShift(game, onTick = () => { }, { think = 0 } = {}) {
    let guard = 0, pause = 0;
    while (game.phase === 'playing' && guard++ < 60 * 700) {
        let did = 'busy';
        if (pause > 0) pause -= 1 / 60;
        else {
            did = botStep(game);
            if (did !== 'busy' && did !== 'idle' && did !== 'load') pause = think;
        }
        game.tick(1 / 60);
        onTick(game, did);
    }
    return game.result();
}
