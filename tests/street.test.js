import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PANE, ONLOOKERS, ONLOOKER_SCALE } from '../street.js';
import { ONLOOKER, onlookerPresence } from '../animations.js';
import { BALANCE } from '../config.js';
import { HALL } from '../viewport.js';

const [topLeft, topRight, bottomRight, bottomLeft] = PANE;
const along = (a, b, x) => a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
const paneTop = x => along(topLeft, topRight, x), paneBottom = x => along(bottomLeft, bottomRight, x);
// What stands on the sill in the hall picture: the scale ends here, and a glass jar used to stand from here to there.
const SCALE_RIGHT = 1548, JAR = [1577, 1634];

test('the onlooker looks into the hall for five seconds every thirty seconds', () => {
  const { every, stay, step } = ONLOOKER;
  assert.equal(BALANCE.onlookerEvery, 30);
  assert.equal(BALANCE.onlookerStay, 5);
  assert.deepEqual([every, stay], [30, 5]);
  assert.equal(onlookerPresence(0), 0, 'nobody at the window when the shift starts');
  assert.equal(onlookerPresence(every - 1), 0);
  for (const visit of [30, 60, 90, 480]) {
    assert.equal(onlookerPresence(visit - step - .01), 0, 'out of sight before he comes up');
    assert.equal(onlookerPresence(visit), 1, 'his head is up on the dot');
    assert.equal(onlookerPresence(visit + stay / 2), 1);
    assert.equal(onlookerPresence(visit + stay), 1, 'still looking at the end of the five seconds');
    assert.equal(onlookerPresence(visit + stay + step + .01), 0, 'gone again');
    assert.equal(onlookerPresence(visit + 15), 0);
  }
  assert.equal(onlookerPresence(NaN), 0);
});

test('he comes up and ducks without a jump and looks in sixteen times in a shift', () => {
  const dt = 1 / 60;
  let lookingFor = 0, visits = 0, before = 0;
  for (let t = 0; t <= BALANCE.shiftSeconds; t += dt) {
    const now = onlookerPresence(t);
    assert.ok(now >= 0 && now <= 1);
    assert.ok(Math.abs(now - before) <= dt / ONLOOKER.step + 1e-9, `no jump at ${t.toFixed(2)} s`);
    if (now === 1) lookingFor += dt;
    if (now > 0 && before === 0) visits++;
    before = now;
  }
  assert.equal(visits, 16);
  assert.ok(Math.abs(lookingFor - 16 * ONLOOKER.stay) < .5, `looked for ${lookingFor.toFixed(1)} s in total`);
});

test('the pane lies inside the hall', () => {
  for (const [x, y] of PANE) assert.ok(x >= 0 && x <= HALL.width && y >= 0 && y <= HALL.height);
  assert.ok(topLeft[0] === bottomLeft[0] && topRight[0] === bottomRight[0] && topLeft[0] < topRight[0]);
  assert.ok(topLeft[1] < bottomLeft[1] && topRight[1] < bottomRight[1]);
});

test('only his head shows over the sill, where the glass jar used to stand', () => {
  assert.equal(ONLOOKERS.length, 1);
  const [x, y, w, h] = ONLOOKERS[0].box, middle = x + w / 2;
  assert.ok(middle > JAR[0] && middle < JAR[1], 'the head is at the right end of the sill');
  assert.ok(Math.abs(middle - (JAR[0] + JAR[1]) / 2) <= 4, 'in the middle of the place the jar took');
  assert.ok(x > SCALE_RIGHT, 'clear of the scale');
  assert.ok(y >= paneTop(middle) + 20, 'well under the bar of the window');
  const shown = (paneBottom(middle) - y) / h;
  assert.ok(shown > .7 && shown < .82, `the sill cuts him under the chin: a head, not a bust (${shown.toFixed(2)})`);
  assert.ok(y + h >= paneBottom(topRight[0]) + 15, 'the picture goes on below the sill, so its cut edge never shows');
});

test('every onlooker picture holds ONLOOKER_SCALE picture pixels per hall pixel', () => {
  for (const { picture, box: [, , w, h] } of ONLOOKERS) {
    const file = readFileSync(new URL('../' + picture, import.meta.url));
    assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 16), 'RIFFWEBPVP8X', 'a WebP picture with transparency');
    assert.ok(file[20] & 0x10, 'it has an alpha channel');
    assert.deepEqual([1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)], [w * ONLOOKER_SCALE, h * ONLOOKER_SCALE]);
  }
});
