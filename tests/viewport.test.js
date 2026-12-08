import test from 'node:test';
import assert from 'node:assert/strict';
import { gamePoint, fitHall, HALL, MAX_TOP_CROP } from '../viewport.js';

const close = (a, b) => Math.abs(a - b) < 1e-6;

test('a screen with the picture proportions shows the whole hall', () => {
    const fit = fitHall(HALL.width / 2, HALL.height / 2);
    assert.ok(close(fit.scale, .5) && close(fit.left, 0) && close(fit.top, 0));
    const p = gamePoint(10 + HALL.width / 2, 5 + HALL.height / 2, { left: 10, top: 5, width: HALL.width / 2, height: HALL.height / 2 });
    assert.ok(close(p.x, HALL.width) && close(p.y, HALL.height));
});

test('a wide screen fills its width and trims only the top, then adds side bars', () => {
    const wide = fitHall(844, 340);
    assert.ok(close(wide.left, 0), 'full width');
    assert.ok(-wide.top / wide.scale <= MAX_TOP_CROP + 1e-6, 'top crop within the limit');
    assert.ok(close(wide.top + HALL.height * wide.scale, 340), 'the bottom row of tables stays on screen');
    const veryWide = fitHall(808, 240);
    assert.ok(veryWide.left > 0, 'side bars');
    assert.ok(close(-veryWide.top / veryWide.scale, MAX_TOP_CROP));
});

test('a taller screen fills its height and trims both sides equally', () => {
    const fit = fitHall(667, 375);
    assert.ok(close(fit.top, 0) && fit.left < 0);
    const p = gamePoint(667 / 2, 375, { left: 0, top: 0, width: 667, height: 375 });
    assert.ok(close(p.x, HALL.width / 2) && close(p.y, HALL.height));
});
