import { STATIONS } from './engine.js';
import { SPRITES } from './sprites.js';
import { HALL_SPRITES } from './hall-sprites.js';
import { HALL, fitHall } from './viewport.js';
import { gaitFrame, romanPanicCell, panicSheetRect, guestPose, drinkLift, walkSheetRect, WALK_CYCLE_START, WALK_TRAY } from './animations.js';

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

// Hall-space layout of the four tables painted in the sketch.
const LAYOUT = [
    {
        depth: 705, hit: [325, 415, 640, 680], emptyTop: 512, label: [470, 404], scale: .42,
        slots: [[468, 563], [548, 556], [505, 552], [428, 562]],
        under: [], over: ['f1'],
        guests: [{ hall: 'cB' }, { hall: 'wH', neck: [392, 505], sway: 1 }, { hall: 'mH', neck: [527, 487], sway: -1, drinker: true }],
        drinker: { mouth: [508, 478], elbow: [548, 524], sleeve: ['#33355a', '#4e6052', '#76583f'] }
    },
    {
        depth: 713, hit: [1190, 440, 1500, 712], emptyTop: 525, label: [1360, 446], scale: .42,
        slots: [[1290, 566], [1395, 560], [1340, 580], [1460, 576]],
        under: ['f2a'], over: ['f2b'],
        guests: [{ key: 'm2', at: T2_MAN, neck: [590, 652], sway: 1, drinker: true }, { key: 'w2', at: T2_WOMAN, neck: [702, 664], sway: -1 }],
        drinker: { mouth: shift([618, 660], T2_MAN), elbow: shift([600, 696], T2_MAN), sleeve: ['#42604a', '#968468', '#525a70'] }
    },
    {
        depth: 900, hit: [120, 600, 600, 777], emptyTop: 690, label: [320, 600], scale: .48,
        slots: [[255, 716], [470, 712], [350, 738], [215, 738]],
        under: [], over: ['f3', 'f3b'],
        guests: [{ key: 's4', at: T3_GUEST, neck: [674, 788], sway: 1, drinker: true }],
        drinker: { mouth: shift([722, 796], T3_GUEST), elbow: shift([706, 852], T3_GUEST), sleeve: ['#3d3b5c', '#7c483a', '#56665a'] }
    },
    {
        depth: 900, hit: [1230, 600, 1700, 777], emptyTop: 690, label: [1450, 600], scale: .48,
        slots: [[1390, 710], [1500, 708], [1445, 735], [1550, 722]],
        under: [], over: ['f4'],
        guests: [{ key: 's4', at: T4_GUEST, neck: [674, 788], sway: 1, drinker: true }],
        drinker: { mouth: shift([722, 796], T4_GUEST), elbow: shift([706, 852], T4_GUEST), sleeve: ['#3d3b5c', '#7c483a', '#56665a'] }
    }
];
const STATUS = { choosing: 'VYBÍRAJÍ', order: 'OBJEDNAT', waiting: 'ČEKAJÍ', eating: 'JEDÍ', pay: 'ZAPLATIT', dirty: 'UKLIDIT' };
// Ready orders stand on the black panel beside the taps, at most five at a time.
const COUNTER = [1196, 1229, 1262, 1295, 1326], COUNTER_SCALE = { coffee: .3, beer: .34, burger: .28 };
const CAPTION_FONT = '"Roboto Condensed","Avenir Next Condensed","Arial Narrow",sans-serif-condensed,sans-serif';

export function hitTable(t, x, y) {
    const { hit: [x0, y0, x1, y1], emptyTop, label } = LAYOUT[t.id - 1];
    if (x >= x0 && x <= x1 && y >= (t.party ? y0 : emptyTop) && y <= y1) return true;
    return t.state !== 'free' && Math.abs(x - label[0]) <= 95 && y >= label[1] - 22 && y <= label[1] + 34;
}
export function hitStation(x, y) {
    if (x >= 480 && x <= 655 && y >= 290 && y <= 560) return 'sink';
    return x >= 655 && x <= 1345 && y >= 250 && y <= 600 ? 'pass' : null;
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const image = src => { const im = new Image(); im.src = src; return im; };

export function renderer(canvas) {
    const art = {
        hall: image('assets/scene/hall.webp'),
        hallSprites: image('assets/scene/hall-sprites.webp'),
        sprites: image('assets/scene/sprites.webp'),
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

    // Couples change clothes and hair from party to party; the two solo tables never look alike.
    function guestVariant(t) {
        if (t.id === 3) return 1;
        if (t.id === 4) return (t.party.id - 1) % 2 * 2;
        return (t.party.id - 1) % 3;
    }
    function guest(person, variant, pose, elapsed, drinking) {
        if (person.hall === 'cB') { hallSprite('cB' + variant); return; }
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
