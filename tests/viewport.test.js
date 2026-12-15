import test from 'node:test';
import assert from 'node:assert/strict';
import { gamePoint, fitHall, HALL, PICTURE, MAX_TOP_CROP } from '../viewport.js';
import { GUESTS } from '../guests.js';

const close = (a, b) => Math.abs(a - b) < 1e-6;
// Phones in landscape, tablets and monitors (CSS pixels).
const SCREENS = [[808, 277], [844, 390], [932, 430], [915, 300], [780, 340], [667, 375], [1280, 800], [1024, 768], [1366, 1024], [1920, 1080], [2560, 1080], [1440, 900]];

test('a screen with the hall proportions shows exactly the hall', () => {
    const fit = fitHall(HALL.width / 2, HALL.height / 2);
    assert.ok(close(fit.scale, .5) && close(fit.left, 0) && close(fit.top, 0));
    const p = gamePoint(10 + HALL.width / 2, 5 + HALL.height / 2, { left: 10, top: 5, width: HALL.width / 2, height: HALL.height / 2 });
    assert.ok(close(p.x, HALL.width) && close(p.y, HALL.height));
});

test('a wide screen fills its width and trims only the top of the hall, never more than the limit', () => {
    const wide = fitHall(844, 340);
    assert.ok(close(wide.left, 0), 'full width');
    assert.ok(-wide.top / wide.scale <= MAX_TOP_CROP + 1e-6, 'top crop within the limit');
    assert.ok(close(wide.top + HALL.height * wide.scale, 340), 'the bottom row of tables stays on screen');
    const veryWide = fitHall(808, 240);
    assert.ok(veryWide.left > 0, 'the hall is narrower than the screen: the walls beside it are shown');
    assert.ok(close(-veryWide.top / veryWide.scale, MAX_TOP_CROP));
});

test('a taller screen shows the whole hall on its bottom edge and the room above it', () => {
    for (const [width, height] of [[667, 375], [1280, 800], [1024, 768], [1920, 1080]]) {
        const fit = fitHall(width, height);
        assert.ok(close(fit.left, 0), `${width}×${height}: full width, nothing cut at the sides`);
        assert.ok(fit.top > 0, `${width}×${height}: the room continues above the hall`);
        assert.ok(close(fit.top + HALL.height * fit.scale, height), 'the hall stands on the bottom of the screen');
        const p = gamePoint(width / 2, height, { left: 0, top: 0, width, height });
        assert.ok(close(p.x, HALL.width / 2) && close(p.y, HALL.height));
    }
});

test('the picture covers every screen: no bars anywhere', () => {
    const sizes = [...SCREENS];
    for (let aspect = 1; aspect <= 4.001; aspect += .05) sizes.push([1000 * aspect, 1000]);
    for (const [width, height] of sizes) {
        const fit = fitHall(width, height);
        const left = fit.left - PICTURE.x * fit.scale, top = fit.top - PICTURE.y * fit.scale;
        assert.ok(left <= 1e-6 && top <= 1e-6, `${width}×${height}: picture starts at ${left.toFixed(1)}, ${top.toFixed(1)}`);
        assert.ok(left + PICTURE.width * fit.scale >= width - 1e-6, `${width}×${height}: picture reaches the right edge`);
        assert.ok(top + PICTURE.height * fit.scale >= height - 1e-6, `${width}×${height}: picture reaches the bottom edge`);
    }
});

test('the guests of every table are inside the screen on phones, tablets and monitors', () => {
    for (const [width, height] of SCREENS) {
        const fit = fitHall(width, height);
        for (const [key, [x, y, w, h]] of Object.entries(GUESTS)) {
            const left = fit.left + x * fit.scale, right = fit.left + (x + w) * fit.scale;
            assert.ok(left >= 0 && right <= width, `${width}×${height}: guests ${key} reach from ${left.toFixed(0)} to ${right.toFixed(0)}`);
            assert.ok(fit.top + y * fit.scale >= 0 && fit.top + (y + h) * fit.scale <= height + 1e-6, `${width}×${height}: guests ${key} fit vertically`);
        }
    }
});

test('the hall lies inside the picture and reaches its bottom edge', () => {
    assert.ok(PICTURE.x >= 0 && PICTURE.x + HALL.width <= PICTURE.width);
    assert.equal(PICTURE.y + HALL.height, PICTURE.height);
});
