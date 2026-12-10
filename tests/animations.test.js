import test from 'node:test';
import assert from 'node:assert/strict';
import { gaitFrame, romanPanicCell, guestPose, walkSheetRect, PANIC_SOURCE_FRAMES, PANIC_DELAY, panicSheetRect, drinkLift, sinkCallCell, sinkCallRect, SINK_CALL } from '../animations.js';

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

test('the barman starts to panic only after five seconds and follows the recorded reaction beats', () => {
  const sourceFrame = seconds => PANIC_SOURCE_FRAMES[romanPanicCell(seconds)];
  assert.equal(romanPanicCell(0), -1);
  assert.equal(PANIC_DELAY, 5);
  assert.equal(romanPanicCell(3.5), -1);
  assert.equal(romanPanicCell(5), -1);
  assert.equal(sourceFrame(5.01), 6, 'raises his hands first');
  assert.ok(sourceFrame(6) >= 11 && sourceFrame(6) < 55, 'then clutches his head');
  assert.ok(sourceFrame(7.6) >= 55 && sourceFrame(7.6) < 81, 'then turns away');
});

test('Roman keeps clutching and turning his head while the delay lasts', () => {
  const seen = new Set();
  for (let t = 10; t < 15; t += 1 / 24) seen.add(PANIC_SOURCE_FRAMES[romanPanicCell(t)]);
  assert.ok(seen.has(29) && seen.has(67));
  assert.ok(![6, 7, 8, 9, 10].some(f => seen.has(f)), 'never drops his hands again');
});

test('every panic cell fits its sheet', () => {
  PANIC_SOURCE_FRAMES.forEach((_, cell) => {
    const r = panicSheetRect(cell);
    assert.ok(r.x + r.width <= 2464 && r.y + r.height <= 1968);
  });
});

test('the drink rises to the mouth and returns to the table', () => {
  assert.equal(drinkLift('eating', 0.5), 0);
  assert.ok(drinkLift('eating', 1.3) > 0 && drinkLift('eating', 1.3) < 1);
  assert.equal(drinkLift('eating', 3), 1);
  assert.ok(drinkLift('eating', 3.8) > 0 && drinkLift('eating', 3.8) < 1);
  assert.equal(drinkLift('waiting', 3), 0);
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
