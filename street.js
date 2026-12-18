// The window onto the street, right of the bar, and who looks in through it. Everything is in hall pixels.

// The glass of the lower pane: an onlooker is drawn only inside it, so the sill and the frame hide the rest of him.
export const PANE = [[1426, 219], [1641, 185], [1641, 420.5], [1426, 392.5]];

// People on the street: they take turns, one per visit (when — animations.js).
// picture: a strip of ONLOOKER_FRAMES frames side by side — eyes to the left, straight ahead, to the right —
// at ONLOOKER_SCALE picture pixels per hall pixel. size: one frame, [width, height].
// neck: the point of a frame, from its top left corner, that is held at the corner of the window.
export const ONLOOKER_SCALE = 3;
export const ONLOOKER_FRAMES = 3;
export const ONLOOKERS = [
    { picture: 'assets/scene/onlooker-1.webp', size: [84, 127], neck: [38, 104] },
    { picture: 'assets/scene/onlooker-2.webp', size: [98, 128], neck: [48, 104] }
];

// They lean in from the bottom right corner of the pane, the end of the sill the hall picture keeps clear:
// nothing may stand there in front of the glass. corner: where the neck is while he looks in, just outside the
// glass; lean: how far the head tilts into the window, in radians; slide: the way back out of sight.
export const PEEK = { corner: [1628, 432], lean: -.32, slide: [69, 92] };

// Where the neck is and how the head leans: away 0 = looking in, 1 = hidden behind the corner.
export function peekPose(away = 0) {
    const { corner: [x, y], lean, slide: [dx, dy] } = PEEK;
    return { x: x + away * dx, y: y + away * dy, angle: lean - away * .2 };
}
