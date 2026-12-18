import test from 'node:test';
import assert from 'node:assert/strict';
import { QUEUE_SIGN, QUEUE_EDGE, CAMPAIGN_SIGN, queueSignTop, hitTable, hitStation } from '../render.js';
import { queueBlink, QUEUE_BLINK } from '../animations.js';
import { fitHall, HALL } from '../viewport.js';

// The dark frame around the plate, and a finger's width beside it: nothing there may answer a touch either.
const EDGE = QUEUE_EDGE, NEAR = 20;
// Landscape phones, with and without the browser's own bars.
const PHONES = [[568, 320], [640, 360], [667, 375], [740, 360], [760, 360], [780, 340], [808, 277], [844, 340], [844, 390], [896, 414], [915, 300], [915, 412], [932, 430]];
// The score, the tray and the pause button float over the top of the hall: 46 CSS pixels under a margin of 4,
// more where the phone keeps a safe area at the top.
const HUD_BOTTOMS = [50, 62];
// The lowest the sign may ever start (hall pixels): the touch areas and plates of the tables begin further down.
const LOWEST = 300;

test('the sign for guests at the door hangs under the ŘEPNÁ KAMPAŇ sign: level, as wide, centred, a little below', () => {
    const [left, top, right, bottom] = CAMPAIGN_SIGN, { x, y, w, h } = QUEUE_SIGN;
    assert.equal(w, right - left, 'as wide as the painted sign');
    assert.equal(x + w / 2, (left + right) / 2, 'centred under it');
    assert.ok(y - bottom >= 4 && y - bottom <= 14, 'a small gap below it');
    assert.ok(w > h, 'it lies level: wider than tall');
    assert.ok(top < y && x >= 0 && y >= 0 && x + w <= HALL.width && y + h <= HALL.height, 'inside the hall');
});

test('the sign is not a control: no table, label or station answers a touch on it or right beside it, wherever it hangs', () => {
    const { x, w, h } = QUEUE_SIGN;
    const states = [{ state: 'free', party: null }, { state: 'order', party: { id: 1 } }, { state: 'pay', party: { id: 1 } }, { state: 'dirty', party: null }];
    for (const mode of states) {
        const tables = [1, 2, 3, 4].map(id => ({ id, ...mode }));
        for (let py = QUEUE_SIGN.y - NEAR; py <= LOWEST + h + NEAR; py += 2) for (let px = x - NEAR; px <= Math.min(HALL.width, x + w + NEAR); px += 2) {
            assert.equal(tables.some(t => hitTable(t, px, py)), false, `a table answers at (${px}, ${py}), tables ${mode.state}`);
            assert.equal(hitStation(px, py), null, `a station answers at (${px}, ${py})`);
        }
    }
});

test('on every phone the sign with its frame is whole on the screen and clear of the score, the tray and the pause button', () => {
    const { x, w, h } = QUEUE_SIGN;
    let moved = 0;
    for (const [width, height] of PHONES) for (const hud of HUD_BOTTOMS) {
        const fit = fitHall(width, height), { scale, left, top } = fit, y = queueSignTop(fit, hud), name = `${width}×${height}, bar ${hud}`;
        assert.ok(top + (y - EDGE) * scale >= hud + 3.99, `${name}: the frame starts below the top bar`);
        assert.ok(top + (y + h + EDGE) * scale <= height, `${name}: above the bottom edge`);
        assert.ok(left + (x - EDGE) * scale >= 0 && left + (x + w + EDGE) * scale <= width, `${name}: between the side edges`);
        assert.ok(y >= QUEUE_SIGN.y && y <= LOWEST, `${name}: under the painted sign, never down among the tables (${Math.round(y)})`);
        if (y > QUEUE_SIGN.y) moved++;
    }
    assert.ok(moved > 0 && moved < PHONES.length, 'only the lowest screens move it down');
    // Tablets and monitors show the room above the hall: there it hangs right under the painted sign.
    for (const [width, height] of [[1024, 768], [1280, 800], [1920, 1080]]) assert.equal(queueSignTop(fitHall(width, height), 62), QUEUE_SIGN.y);
    assert.equal(queueSignTop(fitHall(844, 390)), QUEUE_SIGN.y);
});

test('the sign flashes like a danger light: hard on and off, half of the time lit, under three flashes a second', () => {
    const { period } = QUEUE_BLINK;
    assert.ok(1 / period < 3, 'fewer than three flashes a second');
    assert.ok(period <= 1, 'fast enough to alarm');
    let lit = 0, switches = 0, last = queueBlink(0), frames = 0;
    for (let t = 0; t < period * 10 - 1e-9; t += 1 / 240) {
        const now = queueBlink(t);
        assert.equal(typeof now, 'boolean', 'lit or dark, nothing in between');
        if (now !== last) switches++;
        if (now) lit++;
        last = now; frames++;
        assert.equal(queueBlink(t + period), now, 'the same again one period later');
    }
    assert.equal(switches, 19, 'ten flashes in ten periods');
    assert.ok(Math.abs(lit / frames - .5) < .02, 'lit half of the time');
    assert.equal(queueBlink(0), true, 'it starts lit');
    assert.equal(queueBlink(period * .75), false);
    assert.equal(queueBlink(-period * .25), false, 'time before zero is no exception');
});

test('with reduced motion the sign stays lit and does not flash', () => {
    for (const t of [0, .3, .5, .75, 1.2, 9]) assert.equal(queueBlink(t, true), true);
    assert.equal(queueBlink(NaN), true);
});
