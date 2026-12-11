import { STATIONS } from './engine.js';
import { SPRITES } from './sprites.js';
import { HALL_SPRITES } from './hall-sprites.js';
import { HALL, fitHall } from './viewport.js';
import { gaitFrame, romanPanicCell, panicSheetRect, sinkCallCell, sinkCallRect, guestPose, drinkLift, walkSheetRect, WALK_CYCLE_START, WALK_TRAY } from './animations.js';

// The simulation's floor plan in units; project() places it on the hall picture.
// The same geometry drives drawing and hit testing.
const UNIT = HALL.width / 640;
export function project(x, y) {
    const hallY = y * UNIT;
    return { x: x * UNIT, y: hallY, height: 320 + (hallY - 720) * .4 };
}

// Guests drawn from the first poster's atlas are moved onto the hall's chairs with these offsets.
const T2_MAN = [655, -170], T2_WOMAN = [695, -170], T3_GUEST = [-479, -151], T4_GUEST = [606, -149];
const shift = ([x, y], [dx, dy]) => [x + dx, y + dy];
// Outline of the back of the green chair right of table 4 in the hall picture: it is painted over whoever sits on it.
const T4_RIGHT_CHAIR = [[1625, 655], [1639, 653], [1679, 670], [1689, 679], [1690, 688], [1683, 706], [1673, 743], [1665, 777], [1654, 777], [1653, 751], [1639, 735], [1611, 704], [1610, 696], [1616, 667]];

// Hall-space layout of the four tables painted in the sketch.
// hit: touch rectangles of an occupied table (a free one answers only below emptyTop); the rectangles of
// different tables, their label plates and the stations never share a point;
// guests: the two who always sit there; third: the guest who joins a party of three.
// A guest may be mirrored around the hall column `mirror`, shrunk by `scale` around `foot`,
// take the next clothes (`next`) and get the chair back painted over them again: `cover` is a rounded
// rectangle of the hall picture (the guest then shows only above its lower edge), `mask` an exact outline
// (the guest then shows only above the row `cut`).
const LAYOUT = [
    {
        // Table 1 stands in front of the LABORATOŘE door: its touch area stops left of the door
        // and below the window, so it never meets the sink's (see hitStation).
        depth: 705, hit: [[325, 430, 492, 574], [496, 446, 580, 508], [418, 508, 640, 640]], emptyTop: 512, label: [398, 418], scale: .42,
        slots: [[468, 563], [548, 556], [505, 552], [428, 562]],
        under: [], over: ['f1'],
        guests: [{ hall: 'cB' }, { hall: 'wH', neck: [392, 505], sway: 1 }, { hall: 'mH', neck: [527, 487], sway: -1, drinker: true }],
        third: { key: 's4', at: [-298, -262], neck: [674, 788], sway: 1, next: 1, scale: .92, foot: [357, 640], cover: [316, 556, 82, 90] },
        drinker: { mouth: [508, 478], elbow: [548, 524], sleeve: ['#33355a', '#4e6052', '#76583f'] }
    },
    {
        depth: 713, hit: [[1190, 440, 1500, 574], [1322, 576, 1352, 636]], emptyTop: 525, label: [1360, 446], scale: .42,
        slots: [[1290, 566], [1395, 560], [1340, 580], [1460, 576]],
        under: ['f2a'], over: ['f2b'],
        guests: [{ key: 'm2', at: T2_MAN, neck: [590, 652], sway: 1, drinker: true }, { key: 'w2', at: T2_WOMAN, neck: [702, 664], sway: -1 }],
        third: { key: 's4', at: [797, -262], neck: [674, 788], sway: -1, next: 2, scale: .88, foot: [1448, 650], cover: [1402, 560, 93, 92] },
        drinker: { mouth: shift([618, 660], T2_MAN), elbow: shift([600, 696], T2_MAN), sleeve: ['#42604a', '#968468', '#525a70'] }
    },
    {
        depth: 900, hit: [[120, 584, 222, 644], [120, 644, 600, 777]], emptyTop: 690, label: [320, 600], scale: .48,
        slots: [[255, 716], [470, 712], [350, 738], [215, 738]],
        under: [], over: ['f3', 'f3b'],
        guests: [{ key: 's4', at: T3_GUEST, neck: [674, 788], sway: 1, drinker: true }, { key: 's4', at: T3_GUEST, neck: [674, 788], sway: -1, next: 1, mirror: 349 }],
        drinker: { mouth: shift([722, 796], T3_GUEST), elbow: shift([706, 852], T3_GUEST), sleeve: ['#3d3b5c', '#7c483a', '#56665a'] }
    },
    {
        depth: 900, hit: [[1230, 600, 1318, 640], [1230, 640, 1700, 777]], emptyTop: 690, label: [1450, 600], scale: .48,
        slots: [[1390, 710], [1500, 708], [1445, 735], [1550, 722]],
        under: [], over: ['f4'],
        guests: [{ key: 's4', at: T4_GUEST, neck: [674, 788], sway: 1, drinker: true }, { key: 's4', at: T4_GUEST, neck: [674, 788], sway: -1, next: 2, mirror: 1464, mask: T4_RIGHT_CHAIR, cut: 704 }],
        drinker: { mouth: shift([722, 796], T4_GUEST), elbow: shift([706, 852], T4_GUEST), sleeve: ['#3d3b5c', '#7c483a', '#56665a'] }
    }
];
const STATUS = { choosing: 'VYBÍRAJÍ', order: 'OBJEDNAT', waiting: 'ČEKAJÍ', eating: 'JEDÍ', linger: 'POVÍDAJÍ SI', pay: 'ZAPLATIT', dirty: 'UKLIDIT' };
// The kitchen seen through the pass, the dishwasher's window and the two station areas, in hall pixels.
const KITCHEN = [1175, 326, 158, 73], SINK_WINDOW = [521, 315, 89, 82];
// Sink: the door from its sign down to the MYČKA plate. Pass: the bar, cut back where table 2 and its label begin.
const SINK_ZONE = [[498, 236, 650, 438]], PASS_ZONE = [[655, 250, 1345, 420], [655, 420, 1180, 600]];
const inside = (rects, x, y) => rects.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
// Ready orders stand on the black panel beside the taps, at most five at a time.
const COUNTER = [1196, 1229, 1262, 1295, 1326], COUNTER_SCALE = { coffee: .3, beer: .34, burger: .28 };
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
        hall: image('assets/scene/hall.webp'),
        hallSprites: image('assets/scene/hall-sprites.webp'),
        sprites: image('assets/scene/sprites.webp'),
        kitchen: image('assets/scene/kitchen.webp'),
        call: image('assets/animations/natasha-call.webp'),
        walk: image('assets/animations/vasek-walk.webp'),
        panic: image('assets/animations/roman-panic.webp')
    };
    const c = canvas.getContext('2d');
    let facing = 1, lastX = null, lastY = null;
    const loaded = () => Object.values(art).every(im => im.complete && im.naturalWidth > 0);
    const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

    // A hall sprite exactly where it is in the sketch.
    function hallSprite(name) {
        const [sx, sy, w, h, x, y] = HALL_SPRITES[name];
        c.drawImage(art.hallSprites, sx, sy, w, h, x, y, w, h);
    }
    // A sprite of the first poster's atlas, moved by an offset into the hall.
    function posterSprite(name, [dx, dy]) {
        const [sx, sy, w, h, x, y] = SPRITES[name];
        c.drawImage(art.sprites, sx, sy, w, h, x + dx, y + dy, w, h);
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

    // Guests change clothes and hair from party to party; neighbours at one table never wear the same.
    function guestVariant(t) {
        return (t.party.id - 1) % 3;
    }
    function guest(person, base, pose, elapsed, drinking) {
        const variant = (base + (person.next || 0)) % 3;
        if (person.hall === 'cB') { hallSprite('cB' + variant); return; }
        c.save();
        // Whoever sits behind a chair back shows only above the seat.
        const cut = person.cut ?? (person.cover ? person.cover[1] + person.cover[3] - 2 : 0);
        if (cut) { c.beginPath(); c.rect(0, 0, HALL.width, cut); c.clip(); }
        if (person.mirror) { c.translate(person.mirror * 2, 0); c.scale(-1, 1); }
        if (person.scale) { c.translate(...person.foot); c.scale(person.scale, person.scale); c.translate(-person.foot[0], -person.foot[1]); }
        if (person.key) posterSprite(`${person.key}B${variant}`, person.at);
        let angle = 0, lift = 0;
        if (!reducedMotion.matches) {
            const beat = Math.sin(elapsed * 2.1 + (person.sway > 0 ? 0 : 2.4));
            angle = pose === 'talk' ? beat * .05 : pose === 'gesture' ? Math.sin(elapsed * 6) * .06 : beat * .02;
            if (pose === 'talk' || pose === 'gesture') lift = Math.max(0, Math.sin(elapsed * 5 + person.sway)) * -1.2;
            if (pose === 'sip') angle = drinking ? -.13 * person.sway : .09 * person.sway;
        }
        const neck = person.at ? shift(person.neck, person.at) : person.neck;
        c.save();
        c.translate(neck[0], neck[1] + lift);
        c.rotate(angle);
        c.translate(-neck[0], -neck[1]);
        if (person.hall) hallSprite(person.hall + variant); else posterSprite(`${person.key}H${variant}`, person.at);
        c.restore();
        c.restore();
        // The back of the chair this guest sits on, straight from the hall picture.
        if (person.mask) {
            c.save();
            c.beginPath();
            person.mask.forEach(([x, y], n) => n ? c.lineTo(x, y) : c.moveTo(x, y));
            c.clip();
            c.drawImage(art.hall, 0, 0);
            c.restore();
        }
        if (person.cover) {
            const [x, y, w, h] = person.cover;
            c.save();
            c.beginPath();
            c.roundRect(x, y, w, h, [22, 22, 4, 4]);
            c.clip();
            c.drawImage(art.hall, x, y, w, h, x, y, w, h);
            c.restore();
        }
    }
    function arm(from, to, color, width) {
        const bendX = (from[0] + to[0]) / 2 + (to[0] > from[0] ? -5 : 5), bendY = Math.max(from[1], to[1]) - 4;
        c.lineJoin = c.lineCap = 'round';
        for (const [line, stroke] of [[width + 3, '#17120f'], [width, color]]) {
            c.strokeStyle = stroke;
            c.lineWidth = line;
            c.beginPath();
            c.moveTo(from[0], from[1]);
            c.quadraticCurveTo(bendX, bendY, to[0], to[1] + 6);
            c.stroke();
        }
        const hand = width - 1;
        rect(to[0] - hand / 2 - 1, to[1] - 5, hand + 2, hand + 2, '#17120f');
        rect(to[0] - hand / 2, to[1] - 4, hand, hand, '#e79a6b');
    }
    function table(t, now) {
        const place = LAYOUT[t.id - 1], party = t.party;
        place.under.forEach(hallSprite);
        const elapsed = party ? Math.max(0, now - party.since) : 0, pose = party ? guestPose(t.state, elapsed) : 'idle';
        const served = party?.items ? party.items.filter(i => i.state === 'delivered') : [];
        const drink = served.findIndex(i => i.type !== 'burger');
        const lift = party && !reducedMotion.matches ? drinkLift(t.state, elapsed) : 0;
        if (party) {
            const variant = guestVariant(t);
            for (const person of place.guests) guest(person, variant, pose, elapsed, drink >= 0 && person.drinker);
        }
        place.over.forEach(hallSprite);
        if (t.state === 'pay') prop('bill', ...place.slots[1], place.scale);
        else served.slice(0, 4).forEach((item, n) => {
            const [sx, sy] = place.slots[n];
            if (n !== drink || !lift) { prop(item.type, sx, sy, place.scale); return; }
            const { mouth, elbow, sleeve } = place.drinker, side = mouth[0] < elbow[0] ? 1 : -1;
            const x = sx + (mouth[0] - sx) * lift, y = sy + (mouth[1] + 16 - sy) * lift;
            prop(item.type, x, y, place.scale, pose === 'sip' ? side * .75 : 0);
            arm(elbow, [x + side * 4, y - 14], sleeve[guestVariant(t)], 9);
        });
        if (t.state === 'dirty') prop('plate', ...place.slots[1], place.scale * (t.dirty > 1 ? 1 : .8));
        // The third guest sits nearest to us, on the chair in front of the table.
        if (party?.size > 2 && place.third) guest(place.third, guestVariant(t), pose, elapsed, false);
    }

    // Two cooks at work behind the pass. They fill the black panel; ready orders are drawn in front of them.
    function kitchen(g, time) {
        const [x, y, w, h] = KITCHEN, k = art.kitchen.naturalWidth / w, still = reducedMotion.matches || g.paused;
        c.save();
        c.beginPath();
        c.rect(x, y, w, h);
        c.clip();
        c.drawImage(art.kitchen, x, y, w, h);
        if (!still) {
            // Each cook's strip of the picture bobs by one pixel: the left one tosses the pan, the right one plates.
            for (const [from, to, speed] of [[.03, .36, 7], [.64, .86, 3.2]]) {
                const lift = Math.sin(time * speed) > .3 ? -1 : 0;
                if (lift) c.drawImage(art.kitchen, from * w * k, 0, (to - from) * w * k, h * .74 * k, x + from * w, y + lift, (to - from) * w, h * .74);
            }
            const flame = .5 + .5 * Math.sin(time * 23);
            rect(x + w * .275, y + h * .7 - flame * 2, 6, 2 + flame * 2, '#ffb84d99');
        }
        // A little dimmer than the hall, so the orders on the counter stand out.
        rect(x, y, w, h, '#0d090755');
        c.restore();
        if (g.items.some(i => i.type === 'burger' && i.state === 'preparing')) steam(x + w * .3, y + h * .55, time, .7);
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

    function drawHall(g, time, panicCell, light) {
        c.drawImage(art.hall, 0, 0);
        if (light) headlight(1030, 140, 44, light);
        if (panicCell < 0) hallSprite('roman');
        else {
            const r = panicSheetRect(panicCell);
            c.drawImage(art.panic, r.x, r.y, r.width, r.height, 908, 292, 134, 125);
            hallSprite('counter');
        }
        kitchen(g, time);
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
        const layers = g.tables.map(t => ({ depth: LAYOUT[t.id - 1].depth, draw: () => table(t, g.time) }));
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
        plate('MYČKA', 563, 420, 22, g.v.dirty > 0);
        if (g.queue.length) plate('ČEKAJÍ U VCHODU: ' + g.queue.length, 1650, 470, 22, true);
    }

    return g => {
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
        c.setTransform(fit.scale * ratio, 0, 0, fit.scale * ratio, fit.left * ratio, fit.top * ratio);
        if (!loaded()) { plate('Připravujeme bar…', HALL.width / 2, HALL.height / 2, 34); return; }
        const now = performance.now(), time = g.paused ? g.time : now / 1000;
        const light = g.headlightUntil > now ? Math.min(1, (g.headlightUntil - now) / 500) : 0;
        drawHall(g, time, romanPanicCell(g.romanDelay()), light);
    };
}
