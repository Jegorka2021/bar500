import test from 'node:test';
import assert from 'node:assert/strict';
import { QUEUE_SIGN, QUEUE_GLOW, CAMPAIGN_SIGN, queueSignTop, hitTable, hitStation } from '../render.js';
import { queuePulse, QUEUE_PULSE } from '../animations.js';
import { fitHall, HALL } from '../viewport.js';

const GLOW = QUEUE_GLOW;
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

test('the sign is not a control: no table, label or station answers a touch on it or on its glow, wherever it hangs', () => {
    const { x, w, h } = QUEUE_SIGN;
    const states = [{ state: 'free', party: null }, { state: 'order', party: { id: 1 } }, { state: 'pay', party: { id: 1 } }, { state: 'dirty', party: null }];
    for (const mode of states) {
        const tables = [1, 2, 3, 4].map(id => ({ id, ...mode }));
        for (let py = QUEUE_SIGN.y - GLOW; py <= LOWEST + h + GLOW; py += 2) for (let px = x - GLOW; px <= Math.min(HALL.width, x + w + GLOW); px += 2) {
            assert.equal(tables.some(t => hitTable(t, px, py)), false, `a table answers at (${px}, ${py}), tables ${mode.state}`);
            assert.equal(hitStation(px, py), null, `a station answers at (${px}, ${py})`);
        }
    }
});

test('on every phone the sign and its glow are whole on the screen and clear of the score, the tray and the pause button', () => {
    const { x, w, h } = QUEUE_SIGN;
    let moved = 0;
    for (const [width, height] of PHONES) for (const hud of HUD_BOTTOMS) {
        const fit = fitHall(width, height), { scale, left, top } = fit, y = queueSignTop(fit, hud), name = `${width}×${height}, bar ${hud}`;
        assert.ok(top + (y - GLOW) * scale >= hud + 3.99, `${name}: the glow starts below the top bar`);
        assert.ok(top + (y + h + GLOW) * scale <= height, `${name}: above the bottom edge`);
        assert.ok(left + (x - GLOW) * scale >= 0 && left + (x + w) * scale <= width, `${name}: between the side edges`);
        assert.ok(y >= QUEUE_SIGN.y && y <= LOWEST, `${name}: under the painted sign, never down among the tables (${Math.round(y)})`);
        if (y > QUEUE_SIGN.y) moved++;
    }
    assert.ok(moved > 0 && moved < PHONES.length, 'only the lowest screens move it down');
    // Tablets and monitors show the room above the hall: there it hangs right under the painted sign.
    for (const [width, height] of [[1024, 768], [1280, 800], [1920, 1080]]) assert.equal(queueSignTop(fitHall(width, height), 62), QUEUE_SIGN.y);
    assert.equal(queueSignTop(fitHall(844, 390)), QUEUE_SIGN.y);
});

test('the red glow swells and fades once in a second and a half, smoothly, and never goes out', () => {
    const { period, low, still } = QUEUE_PULSE;
    assert.equal(period, 1.5);
    assert.ok(low >= .3, 'the faintest glow is still plain to see');
    let min = Infinity, max = -Infinity, step = 0, last = queuePulse(0);
    for (let t = 0; t <= period * 4; t += 1 / 60) {
        const v = queuePulse(t);
        min = Math.min(min, v); max = Math.max(max, v); step = Math.max(step, Math.abs(v - last)); last = v;
        assert.ok(Math.abs(v - queuePulse(t + period)) < 1e-9, 'the same again one period later');
    }
    assert.ok(Math.abs(min - low) < .01 && Math.abs(max - 1) < .01, `from ${low} to 1, got ${min}…${max}`);
    assert.ok(step < .03, `no jump from one frame to the next (${step})`);
    assert.ok(Math.abs(queuePulse(period / 2) - 1) < 1e-9, 'brightest in the middle of a pulse');
});

test('with reduced motion the glow stays lit and does not move', () => {
    const { still, low } = QUEUE_PULSE;
    assert.ok(still > low && still <= 1);
    for (const t of [0, .3, .75, 1.2, 9]) assert.equal(queuePulse(t, true), still);
    assert.equal(queuePulse(NaN), still);
});
