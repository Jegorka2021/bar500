import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gaitFrame, romanPanicCell, guestMood, guestFrame, GUEST_FRAME, GUEST_CYCLES, walkSheetRect, PANIC_SOURCE_FRAMES, PANIC_DELAY, panicSheetRect, sinkCallCell, sinkCallRect, SINK_CALL, cookChop, COOK_CHOP, ROBERT, robertFrame, robertRect } from '../animations.js';
import { PASS_PANEL, ROBERT_BOX } from '../render.js';
import { GUESTS, GUEST_SCALE, GUEST_COLUMNS, guestKey } from '../guests.js';
import { TABLES } from '../engine.js';
import { BALANCE } from '../config.js';
import { HALL } from '../viewport.js';

test('Vašek gait follows the 24 fps walk reference and loops the clean 27-frame segment', () => {
  assert.equal(gaitFrame(0), 72);
  assert.equal(gaitFrame(10 / 24), 82);
  assert.equal(gaitFrame(27 / 24), 72);
  assert.equal(gaitFrame(-1), 72);
});

test('maps source frames 72–98 into the 9×3 walk sprite sheet', () => {
  assert.deepEqual(walkSheetRect(72), { x: 0, y: 0, width: 250, height: 330 });
  assert.deepEqual(walkSheetRect(98), { x: 2000, y: 660, width: 250, height: 330 });
  assert.throws(() => walkSheetRect(71));
  assert.throws(() => walkSheetRect(99));
});

test('the barman starts to panic only after ten seconds and follows the recorded reaction beats', () => {
  const sourceFrame = seconds => PANIC_SOURCE_FRAMES[romanPanicCell(seconds)];
  assert.equal(PANIC_DELAY, 10);
  assert.equal(romanPanicCell(0), -1);
  assert.equal(romanPanicCell(PANIC_DELAY - 1.5), -1);
  assert.equal(romanPanicCell(PANIC_DELAY), -1);
  assert.equal(sourceFrame(PANIC_DELAY + .01), 6, 'raises his hands first');
  assert.ok(sourceFrame(PANIC_DELAY + 1) >= 11 && sourceFrame(PANIC_DELAY + 1) < 55, 'then clutches his head');
  assert.ok(sourceFrame(PANIC_DELAY + 2.6) >= 55 && sourceFrame(PANIC_DELAY + 2.6) < 81, 'then turns away');
});

test('Roman keeps clutching and turning his head while the delay lasts', () => {
  const seen = new Set();
  for (let t = PANIC_DELAY + 5; t < PANIC_DELAY + 10; t += 1 / 24) seen.add(PANIC_SOURCE_FRAMES[romanPanicCell(t)]);
  assert.ok(seen.has(29) && seen.has(67));
  assert.ok(![6, 7, 8, 9, 10].some(f => seen.has(f)), 'never drops his hands again');
});

test('every panic cell fits its sheet', () => {
  PANIC_SOURCE_FRAMES.forEach((_, cell) => {
    const r = panicSheetRect(cell);
    assert.ok(r.x + r.width <= 2464 && r.y + r.height <= 1968);
  });
});

test('guests talk among themselves, ask for the waiter with their eyes, wave only after a long wait, worry and are happy', () => {
  for (const state of ['choosing', 'linger', 'dirty', 'free']) assert.equal(guestMood(state), 'talk', state);
  assert.equal(guestMood('order'), 'ask', 'they want to order, but they do not wave yet');
  assert.equal(guestMood('pay'), 'ask', 'they want to pay, but they do not wave yet');
  assert.equal(guestMood('order', false, true), 'call', 'he has not come for long: they wave');
  assert.equal(guestMood('pay', false, true), 'call');
  assert.equal(guestMood('waiting'), 'worry', 'the order is on its way');
  assert.equal(guestMood('eating'), 'happy', 'the order has arrived');
  for (const state of ['order', 'waiting', 'pay']) for (const waving of [false, true]) assert.equal(guestMood(state, true, waving), 'waiter', `${state}: Vašek is at the table`);
  assert.equal(guestMood('eating', true), 'happy');
  assert.equal(guestMood('choosing', true), 'talk');
  for (const state of ['choosing', 'linger', 'waiting', 'eating']) assert.equal(guestMood(state, false, true), guestMood(state), `${state}: waving belongs to asking for the waiter only`);
});

test('every mood shows only its own frames, each for its time, in a loop', () => {
  const { talk, chat, waiter, call, worry, fret, happy, cheer, joy } = GUEST_FRAME;
  const seen = (state, attended = false, waving = false) => { const out = new Set(); for (let t = 0; t < 12; t += .05) out.add(guestFrame(state, t, attended, waving)); return [...out].sort(); };
  assert.deepEqual(seen('choosing'), [talk, chat]);
  assert.deepEqual(seen('linger'), [talk, chat]);
  assert.deepEqual(seen('order'), [talk, chat, waiter], 'no raised hand before the long wait');
  assert.deepEqual(seen('pay'), [talk, chat, waiter]);
  assert.deepEqual(seen('order', false, true), [waiter, call], 'the hand goes up once they wave');
  assert.deepEqual(seen('pay', false, true), [waiter, call]);
  assert.deepEqual(seen('waiting'), [worry, fret], 'worried all the time they wait');
  assert.deepEqual(seen('eating'), [happy, cheer, joy], 'happy all the time they eat');
  assert.deepEqual(seen('waiting', true), [waiter], 'they look at Vašek while he serves them');
  assert.equal(guestFrame('waiting', 0), worry);
  assert.equal(guestFrame('waiting', 1.6), fret);
  assert.equal(guestFrame('waiting', 2.9), worry, 'the cycle starts again');
  assert.equal(guestFrame('eating', 0), happy);
  assert.equal(guestFrame('eating', 1.3), cheer);
  assert.equal(guestFrame('eating', 2.3), joy);
  assert.equal(guestFrame('order', 0, false, true), call, 'a hand goes up first');
  assert.equal(guestFrame('order', 0), talk);
  assert.equal(guestFrame('order', 1.5), waiter, 'a look over to the waiter');
  assert.equal(guestFrame('eating', NaN), happy);
  assert.equal(guestFrame('eating', -3), happy);
  for (const [mood, cycle] of Object.entries(GUEST_CYCLES)) for (const [name, stay] of cycle) {
    assert.ok(name in GUEST_FRAME, `${mood}: ${name} is a frame`);
    assert.ok(stay >= .5, `${mood}: ${name} stays long enough to be read`);
  }
  assert.deepEqual(Object.values(GUEST_FRAME), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});

test('every table has a picture of guests for every party size it can seat', () => {
  TABLES.forEach((table, n) => {
    for (let size = BALANCE.guestsMin; size <= Math.min(BALANCE.guestsMax, table.seats); size++) {
      const box = GUESTS[guestKey(n + 1, size)];
      assert.ok(box, `table ${n + 1}, party of ${size}`);
      const [x, y, w, h] = box;
      assert.ok(x >= 0 && y >= 0 && x + w <= HALL.width && y + h <= HALL.height, 'the picture lies inside the hall');
    }
  });
  assert.equal(guestKey(1, 1), '1-2');
  assert.equal(guestKey(4, 9), '4-3');
});

test('every guests sheet holds its nine frames, three in a row, at GUEST_SCALE picture pixels per hall pixel', () => {
  const frames = Object.keys(GUEST_FRAME).length;
  assert.equal(frames % GUEST_COLUMNS, 0);
  for (const [key, [, , w, h]] of Object.entries(GUESTS)) {
    const file = readFileSync(new URL(`../assets/guests/t${key}.webp`, import.meta.url));
    assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 16), 'RIFFWEBPVP8X', `${key}: a WebP picture with transparency`);
    assert.ok(Number.isInteger(w * GUEST_SCALE) && Number.isInteger(h * GUEST_SCALE), `${key}: a frame is whole pixels`);
    assert.deepEqual([1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)], [w * GUEST_SCALE * GUEST_COLUMNS, h * GUEST_SCALE * frames / GUEST_COLUMNS], `${key}: sheet size`);
  }
});

test('the dishwasher raises her hand once and then loops the beckoning', () => {
  const { fps, intro, loop } = SINK_CALL;
  assert.equal(sinkCallCell(0), 0);
  assert.equal(sinkCallCell((intro - 1) / fps), intro - 1);
  assert.equal(sinkCallCell(intro / fps), intro, 'the loop starts after the intro');
  const seen = new Set();
  for (let frame = intro; frame < intro + loop * 3; frame++) seen.add(sinkCallCell((frame + .5) / fps));
  assert.equal(seen.size, loop, 'every loop cell is used');
  assert.ok(Math.min(...seen) === intro && Math.max(...seen) === intro + loop - 1, 'the raised hand never drops inside the loop');
  for (const cell of seen) {
    const r = sinkCallRect(cell);
    assert.ok(r.x + r.width <= 1246 && r.y + r.height <= 656, 'cell lies inside the sheet');
  }
});

test('the cook chops: knife up, down on the board, up again, faster while a burger is being made', () => {
  const { calm, busy, frames } = COOK_CHOP;
  assert.ok(busy < calm, 'a burger on the way makes him chop faster');
  assert.ok(calm <= .5, 'at least two chops a second even when the kitchen is calm');
  for (const [period, hurry] of [[calm, false], [busy, true]]) {
    const seen = [];
    for (let t = 0; t < period; t += period / 200) { const { frame } = cookChop(t, hurry); if (seen.at(-1) !== frame) seen.push(frame); }
    assert.deepEqual(seen, [frames.up, frames.half, frames.down, frames.half], 'one chop shows every frame in order');
    // The same chop again one period later.
    const later = cookChop(period * 3 + period * .2, hurry), first = cookChop(period * .2, hurry);
    assert.equal(later.frame, first.frame);
    assert.ok(Math.abs(later.since - first.since) < 1e-9);
  }
  // The blade has just hit the board when the down frame begins, and the count restarts at every chop.
  let last = cookChop(0).since, hits = 0;
  for (let t = 1 / 240; t < calm * 4; t += 1 / 240) {
    const { frame, since } = cookChop(t);
    assert.ok(since >= 0 && since < calm);
    if (since < last) { hits++; assert.equal(frame, frames.down, 'the count restarts on the board'); }
    last = since;
  }
  assert.equal(hits, 4);
  assert.deepEqual(cookChop(NaN), cookChop(0));
  assert.equal(cookChop(-5).frame, frames.up);
});

test('the cook picture holds its three chopping frames', () => {
  const file = readFileSync(new URL('../assets/scene/cook.webp', import.meta.url));
  assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 16), 'RIFFWEBPVP8X', 'a WebP picture with transparency');
  assert.deepEqual([1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)], [58 * 2 * Object.keys(COOK_CHOP.frames).length, 115 * 2]);
});

test('Robert loops his joke on the pass without a gap, and just grins when nothing should move', () => {
  const { frames, fps, columns, width, height } = ROBERT, length = frames / fps;
  assert.equal(robertFrame(0), 0);
  let before = 0;
  const seen = new Set();
  for (let t = 0; t < length * 2; t += 1 / 60) {
    const frame = robertFrame(t);
    assert.ok(Number.isInteger(frame) && frame >= 0 && frame < frames);
    assert.ok(frame === before || frame === (before + 1) % frames, `one frame at a time and round again: ${before} -> ${frame} at ${t.toFixed(2)} s`);
    seen.add(frame);
    before = frame;
  }
  assert.equal(seen.size, frames, 'every frame of the sheet is shown');
  assert.equal(robertFrame(length - .01), frames - 1);
  assert.equal(robertFrame(length), 0, 'the last frame is followed by the first');
  assert.ok(length >= 3 && length <= 8, 'a round takes a few seconds');
  assert.equal(robertFrame(2, true), 0, 'still: the grin of the first frame');
  assert.equal(robertFrame(NaN), 0);
  assert.equal(robertFrame(-3), 0);
  const file = readFileSync(new URL('../assets/scene/robert.webp', import.meta.url)), rows = Math.ceil(frames / columns);
  assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 16), 'RIFFWEBPVP8X', 'a WebP picture with transparency');
  assert.ok(file[20] & 0x10, 'it has an alpha channel');
  assert.deepEqual([1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)], [columns * width, rows * height]);
  for (let frame = 0; frame < frames; frame++) {
    const r = robertRect(frame);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= columns * width && r.y + r.height <= rows * height);
    assert.deepEqual([r.width, r.height], [width, height]);
  }
  assert.notDeepEqual(robertRect(0), robertRect(frames - 1));
});

test('he is on the black panel of the pass: in the middle, from its top to where the ready items stand', () => {
  const [px, py, pw, ph] = PASS_PANEL, [x, y, w, h] = ROBERT_BOX;
  assert.ok(x >= px && x + w <= px + pw && y >= py && y + h <= py + ph, 'inside the panel');
  assert.equal(x + w / 2, px + pw / 2, 'in the middle of it');
  assert.equal(y + h, py + ph, 'the counter cuts him at the bottom, where the ready items stand');
  assert.ok(h >= ph - 2, 'as tall as the panel allows');
  assert.deepEqual([w * 2, h * 2], [ROBERT.width, ROBERT.height], 'two picture pixels to a hall pixel, not stretched');
  assert.ok(px >= 0 && px + pw <= HALL.width && py >= 0 && py + ph <= HALL.height);
});
