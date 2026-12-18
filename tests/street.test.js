import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PANE, ONLOOKERS, ONLOOKER_SCALE, ONLOOKER_FRAMES, PEEK, peekPose } from '../street.js';
import { ONLOOKER, onlookerPresence, onlookerVisit, onlookerLook } from '../animations.js';
import { BALANCE } from '../config.js';
import { HALL } from '../viewport.js';

const SHIFT = BALANCE.shiftSeconds;
const [topLeft, topRight, bottomRight, bottomLeft] = PANE;
const along = (a, b, x) => a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
const inPane = ([x, y]) => x > topLeft[0] && x < topRight[0] && y > along(topLeft, topRight, x) && y < along(bottomLeft, bottomRight, x);
// A point of an onlooker's frame, given from its top left corner, on the hall picture for a pose.
function place({ neck: [nx, ny] }, [fx, fy], pose) {
  const x = fx - nx, y = fy - ny, cos = Math.cos(pose.angle), sin = Math.sin(pose.angle);
  return [pose.x + x * cos - y * sin, pose.y + x * sin + y * cos];
}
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
    assert.equal(onlookerPresence(visit - step - .01), 0, 'out of sight before he leans in');
    assert.equal(onlookerPresence(visit), 1, 'he is in on the dot');
    assert.equal(onlookerPresence(visit + stay / 2), 1);
    assert.equal(onlookerPresence(visit + stay), 1, 'still looking at the end of the two seconds');
    assert.equal(onlookerPresence(visit + stay + step + .01), 0, 'gone again');
    assert.equal(onlookerPresence(visit + 15), 0);
  }
  assert.equal(onlookerPresence(NaN), 0);
});

test('he leans in and slips away without a jump, all through the shift', () => {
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

test('while he looks in, his eyes go from side to side', () => {
  const { stay, step, glance } = ONLOOKER, dt = 1 / 60;
  for (const visit of [30, 60]) {
    const seen = [];
    for (let t = visit - step; t <= visit + stay + step; t += dt) {
      const look = onlookerLook(t);
      assert.ok([-1, 0, 1].includes(look));
      if (seen.at(-1) !== look) seen.push(look);
    }
    assert.equal(seen[0], 0, 'straight ahead as he leans in');
    assert.equal(seen.at(-1), 0, 'and as he goes');
    const sides = seen.slice(1, -1);
    assert.equal(sides.length, 4, 'left, right, left, right in the two seconds');
    sides.forEach((look, n) => assert.equal(look, n % 2 ? 1 : -1, 'left and right in turn'));
  }
  assert.ok(glance >= .4, 'a glance is long enough to be noticed on a phone');
  assert.ok(onlookerLook(30 + stay - .01) === 0 && onlookerLook(30 + .01) === 0, 'he looks straight ahead as he comes and as he goes');
  assert.equal(onlookerLook(10), 0);
  assert.equal(onlookerLook(45), 0, 'nobody is there between the visits');
  assert.equal(onlookerLook(NaN), 0);
});

test('the pane lies inside the hall', () => {
  for (const [x, y] of PANE) assert.ok(x >= 0 && x <= HALL.width && y >= 0 && y <= HALL.height);
  assert.ok(topLeft[0] === bottomLeft[0] && topRight[0] === bottomRight[0] && topLeft[0] < topRight[0]);
  assert.ok(topLeft[1] < bottomLeft[1] && topRight[1] < bottomRight[1]);
});

test('they lean in from the bottom right corner of the window and are hidden behind it otherwise', () => {
  const [cx, cy] = PEEK.corner;
  assert.ok(Math.hypot(cx - bottomRight[0], cy - bottomRight[1]) < 25, 'the neck is held at the corner');
  assert.ok(!inPane(PEEK.corner), 'just outside the glass, so the body never shows');
  assert.ok(PEEK.lean < -.15 && PEEK.lean > -.6, 'the head tilts into the window');
  for (const who of ONLOOKERS) {
    const [w, h] = who.size, [nx, ny] = who.neck, shown = peekPose(0), hidden = peekPose(1);
    assert.ok(nx > 0 && nx < w && ny > h / 2 && ny < h);
    // Looking in: the top of the head and the face are behind the glass, clear of the scale.
    for (const part of [[nx, 4], [nx, ny * .45], [nx - w * .2, ny * .45]]) assert.ok(inPane(place(who, part, shown)), `${who.picture}: ${part} shows`);
    for (const part of [[0, 0], [0, ny], [nx, 0]]) assert.ok(place(who, part, shown)[0] > SCALE_RIGHT, 'clear of the scale');
    // Away: no part of the head is left in the window.
    for (let fx = 0; fx <= w; fx += w / 6) for (let fy = 0; fy <= ny; fy += ny / 6) assert.ok(!inPane(place(who, [fx, fy], hidden)), `${who.picture}: ${fx.toFixed(0)},${fy.toFixed(0)} is hidden`);
  }
});

test('every onlooker picture is a strip of three frames at ONLOOKER_SCALE picture pixels per hall pixel', () => {
  assert.equal(ONLOOKER_FRAMES, 3);
  for (const { picture, size: [w, h] } of ONLOOKERS) {
    const file = readFileSync(new URL('../' + picture, import.meta.url));
    assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 16), 'RIFFWEBPVP8X', 'a WebP picture with transparency');
    assert.ok(file[20] & 0x10, 'it has an alpha channel');
    assert.deepEqual([1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)], [w * ONLOOKER_SCALE * ONLOOKER_FRAMES, h * ONLOOKER_SCALE]);
  }
});
