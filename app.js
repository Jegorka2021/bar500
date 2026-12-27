import { gamePoint } from './viewport.js';
import { isPhoneViewport, isLandscape } from './orientation.js';
import { createAudio } from './audio.js';
import { Game, MENU } from './engine.js';
import { renderer, hitTable, hitStation } from './render.js';
import { REVIEW_URL, BALANCE, atRestaurant } from './config.js';

const $ = s => document.querySelector(s);
const room = $('#room'), overlay = $('#overlay'), orientationPanel = $('#orientation'), audio = createAudio();
const draw = renderer(room);
const RECORD_KEY = 'bar500-record-v1', STEP = 1 / 60;
// Whether the game was opened from the QR code on a table (config.js). Only then does the end of a shift ask for
// a review of the real service; opened anywhere else it has no review button and invites to the restaurant.
const AT_RESTAURANT = atRestaurant(location.search);
// Google's "G" mark for the review button.
const GOOGLE_G = '<svg class="g-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.2 5.6c4.2-3.9 7.1-9.6 7.1-16.9z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.2-5.6c-2 1.4-4.9 2.4-8.7 2.4-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';
const picture = type => `<img class="item" src="assets/scene/item-${type}.webp" alt="">`;

let game = null, scene = new Game(), screen = 'menu', record = 0, last = performance.now(), acc = 0, ui = 0;
let orientationPaused = false, pendingStart = null;
// Bottom edge of the score, tray and pause button over the hall, in CSS pixels: the hall's warning sign keeps clear of it.
let hudBottom = 0;
try { record = Number(localStorage.getItem(RECORD_KEY)) || 0; } catch { }

const landscapeNow = () => isLandscape(innerWidth, innerHeight);
const phoneNow = () => isPhoneViewport({ coarse: matchMedia('(pointer: coarse)').matches, width: innerWidth });
function resetClock() { last = performance.now(); acc = 0; }
function setOverlay(markup, layout = '') {
    overlay.className = layout;
    overlay.innerHTML = markup;
}

// Optional extras only: the rotate prompt below never depends on either API being available.
function enterFullscreen() {
    if (!phoneNow() || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    document.documentElement.requestFullscreen({ navigationUI: 'hide' })
        .then(() => window.screen.orientation?.lock?.('landscape'))
        .catch(() => { });
}

function updateOrientation() {
    const landscape = landscapeNow();
    orientationPanel.hidden = landscape;
    if (!landscape) {
        // Only the clock stops; tray, orders, route and the open pass panel stay as they are.
        if (game && screen === 'game') { game.paused = true; orientationPaused = true; screen = 'orientation'; murmur(); }
        return;
    }
    if (orientationPaused) {
        orientationPaused = false;
        game.paused = false;
        screen = 'game';
        resetClock();
        update();
    }
    if (pendingStart !== null) { const tutorial = pendingStart; pendingStart = null; start(tutorial); }
}
window.addEventListener('resize', updateOrientation);
window.addEventListener('orientationchange', () => setTimeout(updateOrientation, 120));
window.screen.orientation?.addEventListener?.('change', updateOrientation);

function menu() {
    game = null;
    scene = new Game();
    screen = 'menu';
    setOverlay(`<img src="assets/scene/poster.webp" alt="Pětistovka: restaurace a bar v Praze"><div class="menu"><img class="logo" src="assets/logo.webp" width="560" height="537" alt="Logo restaurace 500"><small>PĚTISTOVKA</small><h2>Mistři oboru.</h2><p>7 minut, 4 stoly a 1 pan vrchní.</p><div class="buttons"><button data-do="start">Začít šichtu</button></div><small>Rekord spropitného: ${record} Kč</small></div>`, 'poster');
    update();
    murmur();
}
function start(tutorial = false) {
    if (!landscapeNow()) { pendingStart = tutorial; updateOrientation(); return; }
    game = new Game(tutorial);
    screen = 'game';
    setOverlay('');
    resetClock();
    update();
}
function pause() {
    if (!game || game.phase !== 'playing' || screen !== 'game') return;
    game.paused = true;
    screen = 'pause';
    pauseMenu();
    update();
    murmur();
}
// The pause menu and its questions sit in the middle of the screen (layout "center").
function pauseMenu() {
    setOverlay('<small>ČAS SE ZASTAVIL</small><h2>Krátká přestávka.</h2><p>Přijměte objednávku u stolu → klepněte na bar a vezměte hotové položky → doneste je hostům → vyberte platbu → ukliďte stůl → odneste nádobí do myčky. Když stojíte u výdeje, klepnutím na položku na podnosu ji vrátíte.</p><div class="buttons"><button data-do="resume">Pokračovat</button><button data-do="restart" class="secondary">Znovu</button><button data-do="menu" class="secondary">Do menu</button></div>', 'center');
}
// Leaving a shift that is still going on is asked about here, in the overlay, not with the browser's own
// confirm(): a page shown inside another site (the restaurant's) may not open one, and where it does open,
// the window loses focus and the new shift is paused the moment it starts.
function askLeave(restart) {
    setOverlay(`<small>ČAS SE ZASTAVIL</small><h2>${restart ? 'Začít znovu?' : 'Odejít do menu?'}</h2><p>Průběh aktuální směny se ztratí.</p><div class="buttons"><button data-do="${restart ? 'restart' : 'menu'}" data-sure>${restart ? 'Ano, znovu' : 'Ano, do menu'}</button><button data-do="back" class="secondary">Zpět</button></div>`, 'center');
}
function resume() {
    game.paused = false;
    screen = 'game';
    setOverlay('');
    resetClock();
}
function finish() {
    screen = 'result';
    const r = game.result();
    if (r.tips > record) { record = r.tips; try { localStorage.setItem(RECORD_KEY, record); } catch { } }
    const thanks = AT_RESTAURANT
        ? 'Líbila se Vám hra? Na konci své návštěvy nám prosím zanechte hodnocení, a pokud budete spokojeni se skutečnou obsluhou, neváhejte nás potěšit spropitným, jaké si zasloužíme. Děkujeme!'
        : 'Líbila se Vám hra? Přijďte k nám do restaurace a přesvědčte se, že skutečná obsluha je ještě lepší. Těšíme se na Vás!';
    const review = AT_RESTAURANT ? `<a class="review" href="${REVIEW_URL}" target="_blank" rel="noopener">${GOOGLE_G}Ohodnotit na Googlu</a>` : '';
    setOverlay(`<small>ŠICHTA UKONČENA</small><div class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</div><p class="thanks">${thanks}</p><p>Obsloužené stoly: ${r.served} (cíl ${r.target}) · Objednávky: ${r.orders} · Tržba: ${r.revenue} Kč · Spropitné: ${r.tips} Kč<br>Nedokončené stoly: ${r.lost + r.unfinished}<br><small>★ ${r.target} obsloužených stolů · ★ ${BALANCE.tipStar} Kč spropitného · ★ aspoň ${r.target} stolů a žádní hosté neodešli bez obsluhy</small></p><div class="buttons">${review}<button data-do="start">Ještě jednu šichtu</button><button class="secondary" data-do="menu">Do menu</button></div>`, 'result');
    murmur();
}

overlay.addEventListener('click', e => {
    audio.unlock();
    const action = e.target.closest('[data-do]')?.dataset.do;
    if (!action) return;
    if (action === 'start' || action === 'tutorial') { enterFullscreen(); start(action === 'tutorial'); }
    if (action === 'resume') resume();
    if (action === 'back') pauseMenu();
    if (action === 'restart' || action === 'menu') {
        const sure = 'sure' in e.target.closest('[data-do]').dataset;
        if (game?.phase === 'playing' && !sure) { askLeave(action === 'restart'); return; }
        if (action === 'restart') start(game.tutorial); else menu();
    }
});
// Every touch, not only the first: a phone stops the sound after a call or a locked screen,
// and only a touch may start it again. pointerup and touchend are the events phones accept for that.
for (const type of ['pointerup', 'touchend', 'keydown']) document.addEventListener(type, () => audio.unlock(), { passive: true });

$('#pause').onclick = pause;
room.addEventListener('pointerdown', e => {
    if (!game || screen !== 'game') return;
    const { x, y } = gamePoint(e.clientX, e.clientY, room.getBoundingClientRect());
    // Table and station areas never overlap, so the order of these two checks does not matter.
    const table = game.tables.find(t => hitTable(t, x, y)), station = hitStation(x, y);
    if (table) game.go('table', table.id);
    else if (station) game.go(station);
    // The pass panel has no close button: a touch anywhere else in the hall puts it away.
    else game.panel = false;
    update();
});
$('#pass').onclick = e => {
    const item = e.target.closest('[data-item]');
    if (item) game.load(Number(item.dataset.item));
    update();
};
$('#tray').onclick = e => {
    const slot = e.target.closest('[data-slot]');
    if (!slot || !game || screen !== 'game') return;
    if (game.panel) game.unload(Number(slot.dataset.slot));
    else game.message = 'Položku můžete vrátit pouze u výdeje.';
    update();
};

const htmlCache = new WeakMap();
function html(el, value) { if (htmlCache.get(el) !== value) { el.innerHTML = value; htmlCache.set(el, value); } }
function update() {
    const g = game, v = g?.v;
    $('#status').textContent = !g ? 'Bar zavřen' : g.tutorial ? 'Výuka' : g.closed ? 'Zavíráme' : 'Bar otevřen';
    $('#served').textContent = (g?.stats.served || 0) + (g?.tutorial ? '' : ' / ' + BALANCE.targetTables);
    $('#tips').textContent = (g?.stats.tips || 0) + ' Kč';
    const time = Math.ceil(BALANCE.shiftSeconds - (g?.time || 0));
    $('#clock').textContent = g?.tutorial ? '∞' : String(Math.floor(time / 60)).padStart(2, '0') + ':' + String(time % 60).padStart(2, '0');
    const ready = g ? g.items.filter(i => i.state === 'ready') : [];
    html($('#tray'), [0, 1, 2].map(n => {
        const i = v?.tray[n];
        if (i) return `<button data-slot="${i.id}" aria-label="${MENU[i.type].name}, stůl ${i.table}">${picture(i.type)}<span>stůl ${i.table}</span></button>`;
        return `<button data-slot="0" aria-label="${v?.dirty > n ? 'Špinavé nádobí' : 'Volné místo'}">${v?.dirty > n ? picture('plate') : ''}</button>`;
    }).join(''));
    const message = screen !== 'game' ? '' : g.tutorial ? tutorialHint(g) : g.message;
    html($('#toast'), message);
    const passOpen = Boolean(g?.panel) && screen === 'game';
    $('#pass').hidden = !passOpen;
    if (passOpen) html($('#pass'), passMarkup(g, ready));
}
function passMarkup(g, ready) {
    const full = g.v.tray.length >= BALANCE.trayCapacity, hidden = ready.length - g.counter().length;
    const hint = g.v.dirty ? 'Nejprve odneste špinavé nádobí do myčky.' : full ? 'Podnos je plný.' : ready.length ? 'Vyberte hotové položky.' : 'Zatím není nic hotové. Klepnutím do sálu okno zavřete.';
    const buttons = g.counter().map(i => `<button data-item="${i.id}" ${g.v.dirty || full ? 'disabled' : ''}>${picture(i.type)}${MENU[i.type].name} · stůl ${i.table}</button>`).join('');
    const pending = g.items.filter(i => ['queued', 'preparing'].includes(i.state))
        .map(i => `<p>${picture(i.type)}<span>Stůl ${i.table}: ${i.state === 'preparing' ? `připravuje se, <span class="eta">${Math.ceil(i.left)} s</span>` : 've frontě'}</span></p>`).join('');
    return `<b>Výdej · podnos ${g.v.tray.length}/${BALANCE.trayCapacity}</b><p>${hint}</p>${buttons}${hidden > 0 ? `<p>Další hotové položky: ${hidden}</p>` : ''}${pending}`;
}
function tutorialHint(g) {
    if (g.tutorialDone) {
        screen = 'tutorialDone';
        setOverlay(`<small>VÝUKA DOKONČENA</small><h2>Tým je připraven.</h2><p>Zvládli jste celý cyklus obsluhy. Teď zkuste celou směnu: ${BALANCE.shiftSeconds} sekund a hosté až do zavíračky.</p><div class="buttons"><button data-do="start">Začít ostrou směnu</button><button class="secondary" data-do="menu">Do menu</button></div>`);
        game.phase = 'done';
        return '';
    }
    const t = g.tables[0];
    if (g.v.dirty) return 'Klepněte na myčku a odevzdejte nádobí.';
    if (t.state === 'dirty') return 'Klepněte na stůl 1 a skliďte nádobí.';
    if (t.state === 'pay') return 'Hosté chtějí zaplatit. Klepněte na stůl 1.';
    if (t.state === 'eating') return 'Hosté si pochutnávají. Brzy budou platit.';
    if (g.v.tray.length) return 'Klepněte na stůl 1 a podejte espresso.';
    if (t.state === 'waiting') return 'Klepněte na bar a vezměte hotové espresso.';
    return 'Počkejte na nápis OBJEDNAT a klepněte na stůl 1.';
}

document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (screen === 'pause') resume(); else pause(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('blur', pause);

// The murmur of the hall is heard only while a shift is running, a little louder with every table that has guests.
function murmur() {
    const on = game && screen === 'game' && game.phase === 'playing' && !game.paused;
    audio.ambience(on ? .4 + .15 * game.tables.filter(t => t.party).length : 0);
}
function frame(now) {
    const dt = Math.min(.25, (now - last) / 1000);
    last = now;
    if (game && screen === 'game') {
        acc += dt;
        while (acc >= STEP) { game.tick(STEP); acc -= STEP; }
        if (game.phase === 'result') finish();
    }
    if (game) for (const effect of game.effects.splice(0)) {
        if (effect.type === 'order') audio.honk();
        if (effect.type === 'pay') audio.register();
        if (effect.type === 'clear') audio.clink();
        // The cook rings for food; drinks appear on the pass without a bell.
        if (effect.type === 'ready' && effect.station === 'kitchen') audio.bell();
        if (effect.type === 'tip') game.headlightUntil = performance.now() + 1600;
    }
    draw(game || scene, hudBottom);
    if (now - ui > 100) { update(); murmur(); hudBottom = Math.max(0, $('.hud').getBoundingClientRect().bottom - room.getBoundingClientRect().top); ui = now; }
    requestAnimationFrame(frame);
}
menu();
updateOrientation();
requestAnimationFrame(frame);
