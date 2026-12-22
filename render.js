import { STATIONS } from './engine.js';
import { SPRITES } from './sprites.js';
import { HALL_SPRITES } from './hall-sprites.js';
import { HALL, PICTURE, fitHall } from './viewport.js';
import { GUESTS, GUEST_SCALE, GUEST_COLUMNS, guestKey } from './guests.js';
import { PANE, ONLOOKERS, ONLOOKER_CELL, ONLOOKER_COLUMNS, ONLOOKER_POSES, ONLOOKER_BOX, ONLOOKER_STILL, SILL_FRONT, leanPose } from './street.js';
import { gaitFrame, romanPanicCell, panicSheetRect, sinkCallCell, sinkCallRect, guestFrame, walkSheetRect, WALK_CYCLE_START, WALK_TRAY, onlookerPresence, onlookerVisit, onlookerPose, robertFrame, robertRect, cookChop, COOK_CHOP, queueBlink } from './animations.js';

// The simulation's floor plan in units; project() places it on the hall picture.
// The same geometry drives drawing and hit testing.
const UNIT = HALL.width / 640;
export function project(x, y) {
    const hallY = y * UNIT;
    return { x: x * UNIT, y: hallY, height: 320 + (hallY - 720) * .4 };
}

// Hall-space layout of the four tables painted in the sketch.
// hit: touch rectangles of an occupied table (a free one answers only below emptyTop); the rectangles of
// different tables, their label plates and the stations never share a point;
// label: centre of the status plate, placed where no guest's head is;
// slots: where served items stand on the table top. The guests themselves come from guests.js.
const LAYOUT = [
    {
        // Table 1 stands in front of the LABORATOŘE door: its touch area stops left of the door
        // and below the window, so it never meets the sink's (see hitStation).
        depth: 705, hit: [[325, 430, 492, 574], [496, 446, 640, 508], [418, 508, 640, 590]], emptyTop: 512, label: [398, 406], scale: .42,
        slots: [[468, 563], [548, 556], [505, 552], [428, 562]]
    },
    {
        depth: 713, hit: [[1190, 440, 1540, 574], [1322, 576, 1352, 636]], emptyTop: 525, label: [1360, 422], scale: .42,
        slots: [[1290, 566], [1395, 560], [1340, 580], [1460, 576]]
    },
    {
        depth: 900, hit: [[120, 584, 414, 644], [418, 594, 600, 644], [120, 644, 600, 777]], emptyTop: 690, label: [190, 550], scale: .48,
        slots: [[255, 716], [470, 712], [350, 738], [215, 738]]
    },
    {
        depth: 900, hit: [[1230, 600, 1318, 640], [1380, 584, 1700, 640], [1230, 640, 1700, 777]], emptyTop: 690, label: [1640, 520], scale: .48,
        slots: [[1390, 710], [1500, 708], [1445, 735], [1550, 722]]
    }
];
const STATUS = { choosing: 'VYBÍRAJÍ', order: 'OBJEDNAT', waiting: 'ČEKAJÍ', eating: 'JEDÍ', linger: 'POVÍDAJÍ SI', pay: 'ZAPLATIT', dirty: 'UKLIDIT' };
// The dishwasher's window and the two station areas, in hall pixels.
const SINK_WINDOW = [521, 315, 89, 82];
// The kitchen window between the taps and the pass: where one frame of assets/scene/cook.webp lies in the hall
// (the picture holds three frames of chopping at COOK_SCALE picture pixels per hall pixel), where the blade meets
// the cutting board, and the bits that jump off it at every chop: [sideways speed, upward speed, colour].
const COOK = [1114, 289, 58, 115], COOK_SCALE = 2, COOK_BOARD = [1155, 368];
const COOK_BITS = [[-30, 120, '#f08a2c'], [16, 150, '#f6a23a'], [36, 110, '#6fae3c'], [-10, 160, '#e9792a']];
// Sink: the door from its sign down to the MYČKA plate. Pass: the bar, cut back where table 2 and its label begin
// (the label sits above the hands its guests raise to call the waiter).
const SINK_ZONE = [[498, 236, 650, 438]], PASS_ZONE = [[655, 250, 1262, 420], [1262, 250, 1345, 398], [655, 420, 1180, 600]];
// The painted ŘEPNÁ KAMPAŇ sign on the right wall (left, top, right, bottom; it hangs a little askew), and under it
// the sign that tells how many guests wait at the door: level, as wide as the painted one, centred, a little below.
// It is a danger sign and not a control: no touch area reaches it (tests/queue.test.js).
export const CAMPAIGN_SIGN = [1686, 86, 1787, 195];
export const QUEUE_SIGN = { x: 1686, y: 203, w: 101, h: 58 };
// Its frame reaches this far beyond the plate, in hall pixels.
export const QUEUE_EDGE = 3;
// Top of that sign (hall pixels) on a screen fitted like `fit` (fitHall) whose top `clear` CSS pixels are taken by
// the score, the tray and the pause button. It hangs under the painted sign; only on very low phone screens, where
// those cover the painted sign itself, it moves down just enough to stay clear of them.
export function queueSignTop(fit, clear = 0) {
    return Math.max(QUEUE_SIGN.y, (clear + 4 - fit.top) / fit.scale + QUEUE_EDGE);
}
const inside = (rects, x, y) => rects.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
// Ready orders stand on the black panel beside the taps, at most five at a time.
const COUNTER = [1196, 1229, 1262, 1295, 1326], COUNTER_SCALE = { coffee: .3, beer: .34, burger: .28 };
// The black panel of the pass in the hall picture, [x, y, width, height]: ready items stand along its bottom edge.
// Robert, the chef, is seen on it from just below the shoulders, in the middle, behind whatever stands ready;
// his picture is two picture pixels to a hall pixel (ROBERT in animations.js).
export const PASS_PANEL = [1172, 323, 160, 81];
export const ROBERT_BOX = [1204, 324, 96, 80];
const CAPTION_FONT = '"Roboto Condensed","Avenir Next Condensed","Arial Narrow",sans-serif-condensed,sans-serif';

export function hitTable(t, x, y) {
    const { hit, emptyTop, label } = LAYOUT[t.id - 1];
    if (inside(hit, x, y) && (t.party || y >= emptyTop)) return true;
    return t.state !== 'free' && Math.abs(x - label[0]) <= 95 && y >= label[1] - 22 && y <= label[1] + 34;
}
// Station areas share no point with any table area; tests/hit.test.js checks every hall pixel.
export function hitStation(x, y) {
    return inside(SINK_ZONE, x, y) ? 'sink' : inside(PASS_ZONE, x, y) ? 'pass' : null;
}

// Hit testing is also loaded by the Node tests, where there is no window.
const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };
const image = src => { const im = new Image(); im.src = src; return im; };

export function renderer(canvas) {
    const art = {
        hall: image('assets/scene/hall-wide.webp'),
        hallSprites: image('assets/scene/hall-sprites.webp'),
        sprites: image('assets/scene/sprites.webp'),
        cook: image('assets/scene/cook.webp'),
        robert: image('assets/scene/robert.webp'),
        call: image('assets/animations/natasha-call.webp'),
        walk: image('assets/animations/vasek-walk.webp'),
        panic: image('assets/animations/roman-panic.webp')
    };
    // One sheet of guests per table and party size.
    const guests = Object.fromEntries(Object.keys(GUESTS).map(key => [key, image(`assets/guests/t${key}.webp`)]));
    const street = ONLOOKERS.map(o => image(o.picture));
    const c = canvas.getContext('2d');
    let facing = 1, lastX = null, lastY = null;
    const loaded = () => [...Object.values(art), ...Object.values(guests), ...street].every(im => im.complete && im.naturalWidth > 0);
    const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

    // A hall sprite exactly where it is in the sketch.
    function hallSprite(name) {
        const [sx, sy, w, h, x, y] = HALL_SPRITES[name];
        c.drawImage(art.hallSprites, sx, sy, w, h, x, y, w, h);
    }
    // A free-standing prop with its bottom centre at x, bottom.
    function prop(name, x, bottom, scale, angle = 0) {
        const [sx, sy, w, h] = SPRITES[name];
        c.save();
        c.translate(x, bottom - h * scale / 2);
        c.rotate(angle);
        c.drawImage(art.sprites, sx, sy, w, h, -w * scale / 2, -h * scale / 2, w * scale, h * scale);
        c.restore();
    }
    // Cream enamel plate with the gold frame used for every caption in the reference.
    function plate(text, x, y, size, active = false) {
        c.font = `700 ${size}px ${CAPTION_FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        const w = Math.round(c.measureText(text).width + size * .9), h = Math.round(size * 1.4);
        const left = Math.round(Math.max(4, Math.min(HALL.width - w - 4, x - w / 2))), top = Math.round(y - h / 2);
        rect(left - 3, top - 3, w + 6, h + 6, '#17110d');
        rect(left - 2, top - 2, w + 4, h + 4, active ? '#ffe17a' : '#d9a441');
        rect(left, top, w, h, '#2a1d13');
        rect(left + 1, top + 1, w - 2, h - 2, active ? '#ffd04f' : '#efd2a0');
        c.fillStyle = '#1b1410';
        c.fillText(text, left + w / 2, top + h / 2 + 1);
        return { left, bottom: top + h, w };
    }
    function steam(x, y, time, size = 1) {
        if (reducedMotion.matches) return;
        c.fillStyle = '#e8ddd066';
        for (let i = 0; i < 5; i++) {
            const k = (time * .6 + i / 5) % 1;
            c.fillRect(Math.round(x + Math.sin(k * 7 + i) * 4 * size), Math.round(y - k * 26 * size), 3 * size, 3 * size);
        }
    }
    function headlight(x, y, radius, power) {
        const glow = c.createRadialGradient(x, y, 1, x, y, radius);
        glow.addColorStop(0, `rgba(255,252,220,${power})`);
        glow.addColorStop(.2, `rgba(255,232,140,${power * .75})`);
        glow.addColorStop(1, 'rgba(255,200,80,0)');
        rect(x - radius, y - radius, radius * 2, radius * 2, glow);
        const reach = radius * 2.4, beam = c.createLinearGradient(x, 0, x + reach, 0);
        beam.addColorStop(0, `rgba(255,240,170,${power * .6})`);
        beam.addColorStop(1, 'rgba(255,230,140,0)');
        c.fillStyle = beam;
        c.beginPath();
        c.moveTo(x, y - 3); c.lineTo(x + reach, y - radius * .6); c.lineTo(x + reach, y + radius * .8); c.lineTo(x, y + 4);
        c.fill();
    }

    // A table's guests and what stands in front of them. The guests are one picture cut from the hall itself,
    // so nothing has to be layered around them; only the frame changes with how they feel: they talk with each
    // other, look at Vašek while he is at their table, wave at him only after a long wait, worry while the order is
    // on its way and are happy once it is there.
    function table(t, g) {
        const place = LAYOUT[t.id - 1], party = t.party;
        const served = party?.items ? party.items.filter(i => i.state === 'delivered') : [];
        if (party) {
            const key = guestKey(t.id, party.size), [x, y, w, h] = GUESTS[key], k = GUEST_SCALE;
            // With reduced motion the mood still shows, in its first frame.
            const elapsed = reducedMotion.matches ? 0 : Math.max(0, g.time - party.since);
            const frame = guestFrame(t.state, elapsed, g.v.action?.id === t.id, g.waving(t));
            c.drawImage(guests[key], frame % GUEST_COLUMNS * w * k, Math.floor(frame / GUEST_COLUMNS) * h * k, w * k, h * k, x, y, w, h);
        }
        if (t.state === 'pay') prop('bill', ...place.slots[1], place.scale);
        else served.slice(0, 4).forEach((item, n) => prop(item.type, ...place.slots[n], place.scale));
        if (t.state === 'dirty') prop('plate', ...place.slots[1], place.scale * (t.dirty > 1 ? 1 : .8));
    }

    let queueTop = QUEUE_SIGN.y;
    // Guests waiting at the door: a danger sign. Nothing here looks like the cream plates that answer a touch.
    // It flashes hard between a full red plate with white letters and a dark one with red letters; with reduced
    // motion it stays red.
    function queueSign(count, time) {
        const { x, w, h } = QUEUE_SIGN, y = queueTop, lit = queueBlink(time, reducedMotion.matches), e = QUEUE_EDGE;
        rect(x - e, y - e, w + 2 * e, h + 2 * e, '#17110d');
        rect(x - e + 1, y - e + 1, w + 2 * e - 2, h + 2 * e - 2, lit ? '#fff1e6' : '#e02418');
        rect(x, y, w, h, lit ? '#e02418' : '#2a0906');
        const lines = ['ČEKAJÍ U', 'VCHODU: ' + count];
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        // Both lines in one size, the longer one filling the width.
        c.font = `700 20px ${CAPTION_FONT}`;
        const size = Math.min(22, 20 * (w - 12) / Math.max(...lines.map(line => c.measureText(line).width)));
        c.font = `700 ${size}px ${CAPTION_FONT}`;
        c.fillStyle = lit ? '#ffffff' : '#ff5b49';
        lines.forEach((line, n) => c.fillText(line, x + w / 2, y + h / 2 + (n - .5) * (size + 3) + 1));
    }

    // The cook deep in the kitchen, seen through the narrow window between the taps and the pass:
    // he chops on a board with a big knife, and bits fly off at every blow.
    function cook(g, time) {
        const [x, y, w, h] = COOK, still = reducedMotion.matches || g.paused;
        // He chops faster while a burger is being made. Standing still, he holds the knife up, where it shows best.
        const busy = g.items.some(i => i.type === 'burger' && i.state === 'preparing');
        const { frame, since } = still ? { frame: COOK_CHOP.frames.up, since: 1 } : cookChop(time, busy);
        c.drawImage(art.cook, frame * w * COOK_SCALE, 0, w * COOK_SCALE, h * COOK_SCALE, x, y, w, h);
        // The bits jump up and fall back within a third of a second, and never leave the window.
        const flight = .32;
        if (still || since > flight) return;
        const [bx, by] = COOK_BOARD;
        for (const [vx, vy, color] of COOK_BITS) {
            const px = bx + vx * since, py = by - (vy * since - 520 * since * since);
            if (px < x + 2 || px > x + w - 4 || py > by) continue;
            c.fillStyle = color;
            c.fillRect(px, py, 2.4, 2.4);
        }
    }
    // Robert, the chef, on the black panel of the pass: his joke with the knife plays as a loop for the whole shift
    // (animations.js) and stops with the game. Without motion he just grins.
    function robert(g) {
        const [x, y, w, h] = ROBERT_BOX, r = robertRect(robertFrame(g.time, reducedMotion.matches));
        c.drawImage(art.robert, r.x, r.y, r.width, r.height, x, y, w, h);
    }
    // The dishwasher in her window. Idle: the hall picture itself. Calling: she waves Vašek over.
    function sink(g) {
        if (!g.sink.calling) return;
        const [x, y, w, h] = SINK_WINDOW, r = sinkCallRect(reducedMotion.matches ? 4 : sinkCallCell(g.time - g.sink.since));
        c.drawImage(art.call, r.x, r.y, r.width, r.height, x, y, w, h);
    }

    function waiter(g) {
        const v = g.v, p = project(v.x, v.y), moving = v.path.length > 0 && !g.paused && g.phase === 'playing';
        const dx = lastX === null ? 0 : v.x - lastX, dy = lastY === null ? 0 : v.y - lastY;
        lastX = v.x;
        lastY = v.y;
        if (Math.abs(dx) > .02) facing = dx > 0 ? 1 : -1;
        const source = reducedMotion.matches ? WALK_CYCLE_START : gaitFrame(g.time);
        const away = moving && dy < -.01 && Math.abs(dy) > Math.abs(dx);
        c.fillStyle = '#120b0880';
        c.beginPath();
        c.ellipse(p.x, p.y, p.height * .17, p.height * .035, 0, 0, Math.PI * 2);
        c.fill();
        c.save();
        c.translate(p.x, p.y);
        let tx, ty, size = 1;
        if (moving && !away) {
            const r = walkSheetRect(source), k = p.height / 312;
            c.scale(facing * k, k);
            c.drawImage(art.walk, r.x, r.y, r.width, r.height, -105, -326, r.width, r.height);
            [tx, ty] = WALK_TRAY[source - WALK_CYCLE_START];
            tx -= 105;
            ty -= 326;
            size = .75;
        } else if (away) {
            // The reference has one back view; mirroring only the legs gives its second step.
            const [sx, sy, w, h] = SPRITES.back, k = p.height / 418, legs = 300;
            const step = !reducedMotion.matches && (source - WALK_CYCLE_START) * 2 >= 27;
            c.scale(k, k);
            c.translate(0, step ? -3 : 0);
            c.save();
            if (step) c.scale(-1, 1);
            c.drawImage(art.sprites, sx, sy + legs, w, h - legs, -108, legs - 417, w, h - legs);
            c.restore();
            c.drawImage(art.sprites, sx, sy, w, legs, -108, -417, w, legs);
            tx = 106;
            ty = -274;
        } else {
            const [sx, sy, w, h] = SPRITES.idle, k = p.height / 418;
            c.scale(k, k);
            c.drawImage(art.sprites, sx, sy, w, h, -111, -420, w, h);
            tx = 101;
            ty = -276;
        }
        if (v.dirty) {
            for (let i = 0; i < v.dirty; i++) prop('plate', tx, ty + (4 - i * 13) * size, .58 * size);
        } else {
            const propScale = { beer: .6, coffee: .47, burger: .38 };
            v.tray.forEach((item, i) => prop(item.type, tx + (i - (v.tray.length - 1) / 2) * 33 * size, ty + 5 * size, propScale[item.type] * size));
        }
        c.restore();
        if (v.action) {
            c.strokeStyle = '#ffd66b';
            c.lineWidth = 4;
            c.beginPath();
            c.ellipse(p.x, p.y, 46, 12, 0, 0, Math.PI * 2);
            c.stroke();
        }
    }

    // One of the brothers comes out from behind the right post of the window, looks over the hall, turning
    // his head, and goes back (who and where — street.js; when — animations.js). He is behind the glass,
    // seen from the waist up: cut by the pane, so the sill and the post hide the rest of him, and the scale
    // on the sill stays in front of him.
    function onlookers(g) {
        const presence = onlookerPresence(g.time);
        if (!presence) return;
        const still = reducedMotion.matches, n = (onlookerVisit(g.time) - 1) % ONLOOKERS.length;
        const pose = still ? ONLOOKER_STILL : onlookerPose(g.time, ONLOOKER_POSES);
        const [x, y] = leanPose(still ? 0 : (1 - presence) ** 3), [, , w, h] = ONLOOKER_BOX, [cw, ch] = ONLOOKER_CELL;
        const within = (outline, draw) => {
            c.save();
            c.beginPath();
            outline.forEach(([px, py], i) => i ? c.lineTo(px, py) : c.moveTo(px, py));
            c.closePath();
            c.clip();
            draw();
            c.restore();
        };
        within(PANE, () => c.drawImage(street[n], pose % ONLOOKER_COLUMNS * cw, Math.floor(pose / ONLOOKER_COLUMNS) * ch, cw, ch, x, y, w, h));
        within(SILL_FRONT, () => c.drawImage(art.hall, -PICTURE.x, -PICTURE.y));
    }

    function drawHall(g, time, panicCell, light) {
        c.drawImage(art.hall, -PICTURE.x, -PICTURE.y);
        onlookers(g);
        if (light) headlight(1030, 140, 44, light);
        if (panicCell < 0) hallSprite('roman');
        else {
            const r = panicSheetRect(panicCell);
            c.drawImage(art.panic, r.x, r.y, r.width, r.height, 908, 292, 134, 125);
            hallSprite('counter');
        }
        cook(g, time);
        robert(g);
        sink(g);
        g.counter().forEach((item, n) => prop(item.type, COUNTER[n], 404, COUNTER_SCALE[item.type]));
        if (g.items.some(i => i.state === 'preparing')) steam(862, 334, time, 1.2);
        plate('VÝDEJ', 1252, 312, 20, g.counter().length > 0);
        if (g.v.target) {
            const t = g.tables[g.v.target.id - 1], spot = t ? { x: t.ax, y: t.ay } : STATIONS[g.v.target.kind];
            const p = project(spot.x, spot.y);
            c.strokeStyle = '#ffd66bcc';
            c.lineWidth = 3;
            c.beginPath();
            c.ellipse(p.x, p.y, 26, 8, 0, 0, Math.PI * 2);
            c.stroke();
        }
        const layers = g.tables.map(t => ({ depth: LAYOUT[t.id - 1].depth, draw: () => table(t, g) }));
        layers.push({ depth: project(g.v.x, g.v.y).y, draw: () => waiter(g) });
        layers.sort((a, b) => a.depth - b.depth).forEach(layer => layer.draw());
        // Labels stay on top: the art never hides a required action.
        for (const t of g.tables) {
            if (t.state === 'free') continue;
            const box = plate(`${t.id} · ${STATUS[t.state]}`, ...LAYOUT[t.id - 1].label, 24, ['order', 'pay', 'dirty'].includes(t.state));
            if (!t.party) continue;
            rect(box.left, box.bottom + 4, box.w, 7, '#17110d');
            rect(box.left + 1, box.bottom + 5, (box.w - 2) * t.party.s / 100, 5, t.party.s < 35 ? '#c8553a' : '#b9b15e');
        }
        plate('MYČKA', 563, 409, 22, g.v.dirty > 0);
        if (g.queue.length) queueSign(g.queue.length, time);
    }

    // clear: the height of the page's own bar over the top of the canvas (score, tray, pause), in CSS pixels.
    return (g, clear = 0) => {
        // Backing store follows the canvas box, at most two device pixels per CSS pixel.
        const ratio = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
            canvas.width = Math.round(w * ratio);
            canvas.height = Math.round(h * ratio);
        }
        c.setTransform(1, 0, 0, 1, 0, 0);
        rect(0, 0, canvas.width, canvas.height, '#0d0907');
        const fit = fitHall(w, h);
        queueTop = queueSignTop(fit, clear);
        c.setTransform(fit.scale * ratio, 0, 0, fit.scale * ratio, fit.left * ratio, fit.top * ratio);
        if (!loaded()) { plate('Připravujeme bar…', HALL.width / 2, HALL.height / 2, 34); return; }
        const now = performance.now(), time = g.paused ? g.time : now / 1000;
        const light = g.headlightUntil > now ? Math.min(1, (g.headlightUntil - now) / 500) : 0;
        drawHall(g, time, romanPanicCell(g.romanDelay()), light);
    };
}
