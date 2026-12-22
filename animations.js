import { BALANCE } from './config.js';

// Motion timings were sampled from all 121 frames (24 fps) of the project reference clips.
// Vašek uses the clean side-walk segment from Animations/Vašek/...153010... (source frames 72-98).
// Roman panic: neutral 0-5, raise 6-10, clutch 11-54, turn-away 55-80, return 81-87, hold-clutch 88-120.
// Raw reference videos are never decoded at runtime; the game uses keyed sprite sheets cut from them.
export const REFERENCE_FPS = 24;
export const WALK_CYCLE_START = 72;
export const WALK_CYCLE_LENGTH = 27;
export const WALK_SHEET_COLUMNS = 9;
export const WALK_SHEET_CELL_WIDTH = 250;
export const WALK_SHEET_CELL_HEIGHT = 330;
// Centre of the empty brass tray inside each walk cell; the live order is drawn there.
export const WALK_TRAY = [[156, 120], [156, 119], [155, 119], [155, 120], [155, 120], [155, 121], [155, 121], [154, 122], [155, 123], [154, 124], [154, 124], [153, 123], [153, 124], [152, 124], [151, 124], [152, 124], [151, 124], [151, 124], [151, 124], [151, 123], [151, 123], [151, 122], [151, 120], [152, 119], [152, 118], [153, 118], [153, 117]];
// Seconds the barman stays calm after an order is taken (config.js: panicDelayMs).
export const PANIC_DELAY = BALANCE.panicDelayMs / 1000;
export const PANIC_SHEET = { columns: 7, width: 352, height: 328 };
// Source clip frame stored in each cell of assets/animations/roman-panic.webp.
export const PANIC_SOURCE_FRAMES = [6, 7, 8, 9, 10, 11, 14, 17, 20, 23, 26, 29, 32, 35, 38, 41, 44, 47, 50, 53, 55, 57, 59, 61, 64, 67, 70, 73, 76, 79, 81, 83, 85, 87, 90, 94, 98, 102, 106, 110, 114, 118];

export function walkSheetRect(sourceFrame) {
    const index = sourceFrame - WALK_CYCLE_START;
    if (!Number.isInteger(index) || index < 0 || index >= WALK_CYCLE_LENGTH) throw new RangeError('Walk source frame is outside the extracted cycle');
    return {
        x: index % WALK_SHEET_COLUMNS * WALK_SHEET_CELL_WIDTH,
        y: Math.floor(index / WALK_SHEET_COLUMNS) * WALK_SHEET_CELL_HEIGHT,
        width: WALK_SHEET_CELL_WIDTH,
        height: WALK_SHEET_CELL_HEIGHT
    };
}

export function gaitFrame(elapsedSeconds) {
    const seconds = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
    return WALK_CYCLE_START + Math.floor(seconds * REFERENCE_FPS) % WALK_CYCLE_LENGTH;
}

// Sheet cell for Roman's panic, or -1 while he is calm. Once the clip has played it repeats
// from the head-clutch, so he keeps holding and turning his head until the order is picked up.
export function romanPanicCell(delaySeconds) {
    if (!(delaySeconds > PANIC_DELAY)) return -1;
    let frame = 6 + (delaySeconds - PANIC_DELAY) * REFERENCE_FPS;
    if (frame >= 121) frame = 11 + (frame - 11) % 110;
    let cell = 0;
    while (cell + 1 < PANIC_SOURCE_FRAMES.length && PANIC_SOURCE_FRAMES[cell + 1] <= frame) cell++;
    return cell;
}

// The dishwasher's beckoning, cut from Animations/Natasha/natasha-call.mp4 (Higgsfield, 12 fps):
// four cells of raising the hand, then a 24-cell wave-and-beckon loop.
export const SINK_CALL = { columns: 7, width: 178, height: 164, fps: 12, intro: 4, loop: 24 };

// Sheet cell while she calls for the dishes; elapsed = seconds since the call began.
export function sinkCallCell(elapsedSeconds) {
    const frame = Math.floor(Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0) * SINK_CALL.fps);
    return frame < SINK_CALL.intro ? frame : SINK_CALL.intro + (frame - SINK_CALL.intro) % SINK_CALL.loop;
}

export function sinkCallRect(cell) {
    const { columns, width, height } = SINK_CALL;
    return { x: cell % columns * width, y: Math.floor(cell / columns) * height, width, height };
}

// Robert, the chef, on the black panel of the pass (render.js), cut from a Higgsfield clip made from his avatar
// (12 fps; the jacket made white, so that he shows on the black): he grins with a knife in his hand, draws it
// across his neck as a joke and grins again. The clip ends as it begins, so it plays as a loop without a gap.
// He is seen from just below the shoulders; at the sides he melts into the black instead of ending in a straight cut.
// One frame is `width` x `height` picture pixels, `columns` of them in a row.
export const ROBERT = { columns: 10, width: 192, height: 160, fps: 12, frames: 54 };

// Which frame shows at this second of the shift. Still (nothing should move): the first one, the grin.
export function robertFrame(shiftSeconds, still = false) {
    if (still || !Number.isFinite(shiftSeconds)) return 0;
    return Math.floor(Math.max(0, shiftSeconds) * ROBERT.fps) % ROBERT.frames;
}

export function robertRect(frame) {
    const { columns, width, height } = ROBERT;
    return { x: frame % columns * width, y: Math.floor(frame / columns) * height, width, height };
}

export function panicSheetRect(cell) {
    const { columns, width, height } = PANIC_SHEET;
    return { x: cell % columns * width, y: Math.floor(cell / columns) * height, width, height };
}

// Frames of a guests sheet (guests.js), in reading order — three in a row. The guests never look at the player:
// talk, chat — they talk with each other; waiter — they look at Vašek; call — they look out for him and one of
// them raises a hand; worry, fret — the order is long in coming and they are worried; happy, cheer, joy — it has arrived.
export const GUEST_FRAME = { talk: 0, chat: 1, waiter: 2, call: 3, worry: 4, fret: 5, happy: 6, cheer: 7, joy: 8 };

// What a table's guests are up to. attended: Vašek is at their table taking the order, serving or cashing up.
// waving: they have waited for him so long that they wave (engine.js: waving). Until then they only ask with
// their eyes: they go on talking and look over to him now and then.
export function guestMood(tableState, attended = false, waving = false) {
    if (attended && (tableState === 'order' || tableState === 'waiting' || tableState === 'pay')) return 'waiter';
    if (tableState === 'order' || tableState === 'pay') return waving ? 'call' : 'ask';
    if (tableState === 'waiting') return 'worry';
    if (tableState === 'eating') return 'happy';
    return 'talk';
}

// The frames of every mood with the seconds each one stays.
export const GUEST_CYCLES = {
    talk: [['talk', 1.3], ['chat', 1]],
    waiter: [['waiter', 1]],
    ask: [['talk', 1.3], ['waiter', 1.1], ['chat', 1]],
    call: [['call', 1], ['waiter', .7]],
    worry: [['worry', 1.5], ['fret', 1.3]],
    happy: [['happy', 1.2], ['cheer', 1], ['joy', 1]]
};

// Which frame a table's guests show after elapsedSeconds of their present state.
export function guestFrame(tableState, elapsedSeconds, attended = false, waving = false) {
    const cycle = GUEST_CYCLES[guestMood(tableState, attended, waving)], length = cycle.reduce((sum, [, stay]) => sum + stay, 0);
    let left = (Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0) % length;
    for (const [name, stay] of cycle) {
        if (left < stay) return GUEST_FRAME[name];
        left -= stay;
    }
    return GUEST_FRAME[cycle[0][0]];
}

// The sign for guests waiting at the door is a danger sign: it flashes red, hard on and hard off, once every
// `period` seconds — plain to see, and far below the three flashes a second that are unsafe to look at.
export const QUEUE_BLINK = { period: .8 };

// Whether that sign is lit at this moment. Without motion it simply stays lit.
export function queueBlink(seconds, still = false) {
    if (still || !Number.isFinite(seconds)) return true;
    const { period } = QUEUE_BLINK;
    return ((seconds % period) + period) % period < period / 2;
}

// The cook in the kitchen window chops with a big knife (render.js draws him; assets/scene/cook.webp).
// One chop lasts `calm` seconds, `busy` while a burger is being made. Frames of the strip: knife raised,
// halfway, down on the board. The knife is held up, comes down fast, rests on the board and goes up again.
export const COOK_CHOP = { calm: .46, busy: .3, frames: { up: 0, half: 1, down: 2 } };

// Which frame the cook shows, and how many seconds ago the blade last hit the board.
export function cookChop(seconds, busy = false) {
    const period = busy ? COOK_CHOP.busy : COOK_CHOP.calm, time = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    const phase = time / period % 1, { up, half, down } = COOK_CHOP.frames;
    const frame = phase < .38 ? up : phase < .5 ? half : phase < .86 ? down : half;
    return { frame, since: ((phase - .5 + 1) % 1) * period };
}

// The onlookers at the window (street.js). Every `every` seconds of the shift one of them looks in for `stay`
// seconds; coming out from behind the window post takes `step` seconds before that, going back the same after it.
export const ONLOOKER = { every: BALANCE.onlookerEvery, stay: BALANCE.onlookerStay, step: .3 };

// Which visit is on: 1 for the first, 2 for the second…, 0 before the first one.
// The onlookers take turns by this number. The first visit comes `every` seconds into the shift.
export function onlookerVisit(shiftSeconds) {
    const time = Number.isFinite(shiftSeconds) ? shiftSeconds : 0;
    return Math.max(0, Math.floor((time + ONLOOKER.step) / ONLOOKER.every));
}

// How far he has come out: 0 while he is out of sight, 1 while he looks into the hall.
export function onlookerPresence(shiftSeconds) {
    const { every, stay, step } = ONLOOKER, visit = onlookerVisit(shiftSeconds);
    if (visit < 1) return 0;
    // Seconds since he was all the way in; negative while he is still coming out.
    const looking = shiftSeconds - visit * every;
    return Math.max(0, Math.min(1, looking / step + 1, (stay - looking) / step + 1));
}

// Which of the `poses` of his sheet he is in. He turns his head once, over the whole time he looks in:
// the first pose as he comes out, the last one as he goes — he does not turn back and does not linger.
export function onlookerPose(shiftSeconds, poses) {
    const { every, stay } = ONLOOKER, visit = onlookerVisit(shiftSeconds);
    if (visit < 1 || !(poses > 0)) return 0;
    return Math.max(0, Math.min(poses - 1, Math.floor((shiftSeconds - visit * every) / stay * poses + 1e-9)));
}
