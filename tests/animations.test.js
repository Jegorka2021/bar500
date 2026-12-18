import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gaitFrame, romanPanicCell, guestPose, guestFrame, GUEST_FRAME, walkSheetRect, PANIC_SOURCE_FRAMES, PANIC_DELAY, panicSheetRect, sinkCallCell, sinkCallRect, SINK_CALL, cookChop, COOK_CHOP } from '../animations.js';
import { GUESTS, GUEST_SCALE, guestKey } from '../guests.js';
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

test('guests rest, gesture while talking and drink only when a beer is on the table', () => {
  const { rest, gesture, drink } = GUEST_FRAME;
  assert.equal(guestFrame('waiting', 0.5), rest);
  assert.equal(guestFrame('waiting', 1.5), gesture, 'a gesture now and then while they talk');
  assert.equal(guestFrame('linger', 3.6), gesture);
  assert.equal(guestFrame('eating', 2.2, true), drink);
  assert.equal(guestFrame('eating', 3.0, true), drink);
  assert.equal(guestFrame('eating', 3.0, false), rest, 'no beer, nothing to drink');
  assert.equal(guestFrame('eating', 4.5, true), gesture);
  assert.equal(guestFrame('eating', 0.3, true), rest);
  for (const state of ['order', 'pay', 'dirty', 'free']) assert.equal(guestFrame(state, 2.2, true), rest);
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

test('every guests strip holds its three frames at GUEST_SCALE picture pixels per hall pixel', () => {
  for (const [key, [, , w, h]] of Object.entries(GUESTS)) {
    const file = readFileSync(new URL(`../assets/guests/t${key}.webp`, import.meta.url));
    assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 16), 'RIFFWEBPVP8X', `${key}: a WebP picture with transparency`);
    assert.deepEqual([1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)], [w * GUEST_SCALE * Object.keys(GUEST_FRAME).length, h * GUEST_SCALE], `${key}: strip size`);
  }
});

test('guests talk while waiting and loop conversation, toast, sip, lower, and gesture while eating', () => {
  assert.equal(guestPose('choosing', 2), 'talk');
  assert.equal(guestPose('waiting', 2), 'talk');
  assert.equal(guestPose('eating', 0.5), 'talk');
  assert.equal(guestPose('eating', 1.2), 'raise-drink');
  assert.equal(guestPose('eating', 2.2), 'hold-drink');
  assert.equal(guestPose('eating', 3.0), 'sip');
  assert.equal(guestPose('eating', 3.7), 'lower-drink');
  assert.equal(guestPose('eating', 4.5), 'gesture');
  assert.equal(guestPose('eating', 5.1), 'talk');
  assert.equal(guestPose('linger', 1.2), 'talk');
  assert.equal(guestPose('pay', 1.2), 'idle');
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
