import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PANE, ONLOOKERS, ONLOOKER_CELL, ONLOOKER_SCALE, ONLOOKER_FOOT, ONLOOKER_COLUMNS, ONLOOKER_POSES, ONLOOKER_BOX, ONLOOKER_STILL, SILL_FRONT, LEAN, leanPose } from '../street.js';
import { ONLOOKER, onlookerPresence, onlookerVisit, onlookerPose } from '../animations.js';
import { BALANCE } from '../config.js';
import { HALL } from '../viewport.js';

const SHIFT = BALANCE.shiftSeconds;
const [topLeft, topRight, bottomRight, bottomLeft] = PANE;
const along = (a, b, x) => a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
const inPane = ([x, y]) => x > topLeft[0] && x < topRight[0] && y > along(topLeft, topRight, x) && y < along(bottomLeft, bottomRight, x);
// What stands on the sill in the hall picture: the scale ends here.
const SCALE_RIGHT = 1548;

test('an onlooker looks into the hall for two seconds every thirty seconds', () => {
  const { every, stay, step } = ONLOOKER;
  assert.equal(BALANCE.onlookerEvery, 30);
  assert.equal(BALANCE.onlookerStay, 2);
  assert.deepEqual([every, stay], [30, 2]);
  assert.equal(onlookerPresence(0), 0, 'nobody at the window when the shift starts');
  assert.equal(onlookerPresence(every - 1), 0);
  for (const visit of [30, 60, 90, SHIFT - every]) {
    assert.equal(onlookerPresence(visit - step - .01), 0, 'out of sight before he comes out');
    assert.equal(onlookerPresence(visit), 1, 'he is in on the dot');
    assert.equal(onlookerPresence(visit + stay / 2), 1);
    assert.equal(onlookerPresence(visit + stay), 1, 'still looking at the end of the two seconds');
    assert.equal(onlookerPresence(visit + stay + step + .01), 0, 'gone again');
    assert.equal(onlookerPresence(visit + 15), 0);
  }
  assert.equal(onlookerPresence(NaN), 0);
});

test('he comes out and goes back without a jump, all through the shift', () => {
  const dt = 1 / 60, { every, stay, step } = ONLOOKER, whole = Math.floor((SHIFT - stay - step) / every);
  let lookingFor = 0, before = 0;
  for (let t = 0; t <= SHIFT; t += dt) {
    const now = onlookerPresence(t);
    assert.ok(now >= 0 && now <= 1);
    assert.ok(Math.abs(now - before) <= dt / step + 1e-9, `no jump at ${t.toFixed(2)} s`);
    if (now === 1) lookingFor += dt;
    before = now;
  }
  assert.equal(whole, 14, 'fourteen whole visits fit into the shift');
  assert.ok(lookingFor >= whole * stay - .5 && lookingFor <= (whole + 1) * stay, `looked for ${lookingFor.toFixed(1)} s in total`);
});

test('the two onlookers take turns, one per visit', () => {
  const { every, stay, step } = ONLOOKER;
  assert.equal(ONLOOKERS.length, 2);
  assert.equal(onlookerVisit(0), 0);
  assert.equal(onlookerVisit(every - step - .01), 0);
  const who = time => (onlookerVisit(time) - 1) % ONLOOKERS.length;
  for (let n = 1; n * every < SHIFT; n++) {
    const at = n * every;
    assert.equal(onlookerVisit(at), n);
    // The same person from the first moment he shows to the last.
    for (const t of [at - step + .01, at, at + stay / 2, at + stay + step - .01]) {
      assert.ok(onlookerPresence(t) > 0);
      assert.equal(who(t), (n - 1) % 2, `visit ${n} at ${t.toFixed(2)} s`);
    }
  }
  assert.notEqual(ONLOOKERS[0].picture, ONLOOKERS[1].picture);
});

test('while he looks in, he turns his head once, from the first pose to the last', () => {
  const { stay, step } = ONLOOKER, dt = 1 / 60, last = ONLOOKER_POSES - 1;
  for (const visit of [30, 60]) {
    let before = 0;
    const seen = new Set();
    for (let t = visit - step; t <= visit + stay + step; t += dt) {
      const pose = onlookerPose(t, ONLOOKER_POSES);
      assert.ok(Number.isInteger(pose) && pose >= 0 && pose <= last);
      assert.ok(pose === before || pose === before + 1, `one pose at a time, never back: ${before} -> ${pose} at ${t.toFixed(2)} s`);
      seen.add(pose);
      before = pose;
    }
    assert.equal(seen.size, ONLOOKER_POSES, 'every pose of the sheet is shown');
    assert.equal(onlookerPose(visit - step + .01, ONLOOKER_POSES), 0, 'the first pose as he comes out');
    assert.equal(onlookerPose(visit, ONLOOKER_POSES), 0);
    assert.equal(onlookerPose(visit + stay / 2, ONLOOKER_POSES), Math.floor(ONLOOKER_POSES / 2), 'half way through the turn in the middle');
    assert.equal(onlookerPose(visit + stay - .01, ONLOOKER_POSES), last);
    assert.equal(onlookerPose(visit + stay + step - .01, ONLOOKER_POSES), last, 'he goes in the last pose: no turning back, no lingering');
  }
  assert.ok(stay / ONLOOKER_POSES >= 1 / 24 && stay / ONLOOKER_POSES <= 1 / 8, 'between 8 and 24 poses a second');
  assert.ok(step <= .35, 'he is gone at once');
  assert.equal(onlookerPose(10, ONLOOKER_POSES), 0);
  assert.equal(onlookerPose(NaN, ONLOOKER_POSES), 0);
  assert.equal(onlookerPose(31, 0), 0);
});

test('the pane lies inside the hall', () => {
  for (const [x, y] of PANE) assert.ok(x >= 0 && x <= HALL.width && y >= 0 && y <= HALL.height);
  assert.ok(topLeft[0] === bottomLeft[0] && topRight[0] === bottomRight[0] && topLeft[0] < topRight[0]);
  assert.ok(topLeft[1] < bottomLeft[1] && topRight[1] < bottomRight[1]);
});

test('they stand behind the right post of the window, seen from the waist up', () => {
  const [x, y, w, h] = ONLOOKER_BOX, right = topRight[0], sill = bx => along(bottomLeft, bottomRight, bx);
  assert.ok(Math.abs(x + w - right) < 1e-6, 'the post cuts him on the right: the poses end at the edge of the glass');
  assert.ok(y + h >= sill(right) && y + h - sill(right) < 4, 'and the sill cuts him below');
  assert.ok(Math.abs(y + h - ONLOOKER_FOOT / ONLOOKER_SCALE - sill(right)) < 1e-6, 'held at the bottom right corner of the pane, whatever his size');
  assert.ok(inPane([x + 1, y + 1]) && inPane([x + w - 1, y + 1]), 'his head is behind the glass');
  // Waist up, not a head in the corner — but a little smaller than the owner's video had him:
  // he takes about two thirds of the height of the glass and half of its width.
  const tall = h / (bottomRight[1] - topRight[1]), wide = w / (right - topLeft[0]);
  assert.ok(tall >= .6 && tall <= .72, `${h.toFixed(1)} px tall`);
  assert.ok(wide >= .42 && wide <= .55, `${w.toFixed(1)} px wide`);
  assert.ok(ONLOOKER_SCALE > 1.5, 'smaller than one and a half picture pixels to a hall pixel made him');
  assert.deepEqual(leanPose(0), [x, y]);
});

test('he comes and goes along the sill and is out of sight behind the post otherwise', () => {
  const [x, y, w] = ONLOOKER_BOX, [dx, dy] = LEAN.slide, slope = (bottomRight[1] - bottomLeft[1]) / (bottomRight[0] - bottomLeft[0]);
  assert.ok(dx > 0 && Math.abs(dy / dx - slope) < 1e-9, 'the sill keeps cutting him at the waist all the way');
  assert.ok(leanPose(1)[0] >= topRight[0] - 1e-6, 'away: nothing of him is left in the window');
  assert.deepEqual(leanPose(1), [x + dx, y + dy]);
  let before = x;
  for (let away = 0; away <= 1; away += .05) {
    const [px, py] = leanPose(away);
    assert.ok(px >= before && px <= x + w + 1e-9, 'only to the right, behind the post');
    assert.ok(Math.abs((py - y) - (px - x) * slope) < 1e-9);
    before = px;
  }
});

test('the scale on the sill stays in front of them', () => {
  const [x, y, w, h] = ONLOOKER_BOX;
  assert.ok(SILL_FRONT.length >= 3);
  for (const [px, py] of SILL_FRONT) {
    assert.ok(px <= SCALE_RIGHT && px >= topLeft[0], 'only the scale, nothing right of it');
    assert.ok(py >= 0 && py <= HALL.height);
  }
  const xs = SILL_FRONT.map(p => p[0]), ys = SILL_FRONT.map(p => p[1]);
  assert.ok(Math.max(...xs) > x && Math.min(...ys) < y + h && Math.max(...ys) > y, 'it covers the part of the scale he would otherwise hide');
  assert.ok(x < SCALE_RIGHT, 'his elbow does reach behind the scale');
});

test('every onlooker picture is a sheet of poses at ONLOOKER_SCALE picture pixels per hall pixel', () => {
  const [, , w, h] = ONLOOKER_BOX, [cw, ch] = ONLOOKER_CELL, rows = Math.ceil(ONLOOKER_POSES / ONLOOKER_COLUMNS);
  assert.equal(ONLOOKER_POSES, 25);
  assert.ok(Math.abs(w * ONLOOKER_SCALE - cw) < 1e-6 && Math.abs(h * ONLOOKER_SCALE - ch) < 1e-6, 'a pose is drawn whole');
  assert.ok(Number.isInteger(ONLOOKER_STILL) && ONLOOKER_STILL >= 0 && ONLOOKER_STILL < ONLOOKER_POSES);
  for (const { picture } of ONLOOKERS) {
    const file = readFileSync(new URL('../' + picture, import.meta.url));
    assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 16), 'RIFFWEBPVP8X', 'a WebP picture with transparency');
    assert.ok(file[20] & 0x10, 'it has an alpha channel');
    assert.deepEqual([1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)], [cw * ONLOOKER_COLUMNS, ch * rows]);
  }
});
