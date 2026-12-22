// The window onto the street, right of the bar, and who looks in through it. Everything is in hall pixels.

// The glass of the lower pane: an onlooker is drawn only inside it, so the sill and the frame hide the rest of him.
export const PANE = [[1426, 219], [1641, 185], [1641, 420.5], [1426, 392.5]];

// Two brothers on the street: they take turns, one per visit (when — animations.js).
// picture: a sheet of ONLOOKER_POSES poses, ONLOOKER_COLUMNS in a row; one pose is ONLOOKER_CELL picture pixels,
// ONLOOKER_SCALE of them to a hall pixel — raise it to make the brothers smaller. From the first pose to the
// last he turns his head from the far end of the hall to the tables under the window; his eyes are on the hall
// in every pose, never on the player. Both wear a long-sleeved shirt: the first a light blue one, the second a white one.
export const ONLOOKER_CELL = [186, 282];
export const ONLOOKER_SCALE = 1.76;
export const ONLOOKER_COLUMNS = 5;
export const ONLOOKER_POSES = 25;
export const ONLOOKERS = [
    { picture: 'assets/scene/brother-1.webp' },
    { picture: 'assets/scene/brother-2.webp' }
];

// Where a pose lies while he looks in, [x, y, width, height]: he stands behind the right post of the window,
// seen from the waist up. The post cuts him on the right and the sill below — the poses end there: the right
// edge of a pose is the edge of the glass, and all but its last ONLOOKER_FOOT picture pixels are above the
// bottom right corner of the pane. Held at that corner, he stays cut by both whatever his size.
const [, , bottomRight, bottomLeft] = PANE;
export const ONLOOKER_FOOT = 2.25;
export const ONLOOKER_BOX = [
    bottomRight[0] - ONLOOKER_CELL[0] / ONLOOKER_SCALE,
    bottomRight[1] - (ONLOOKER_CELL[1] - ONLOOKER_FOOT) / ONLOOKER_SCALE,
    ONLOOKER_CELL[0] / ONLOOKER_SCALE,
    ONLOOKER_CELL[1] / ONLOOKER_SCALE
];
// The pose shown when nothing should move (prefers-reduced-motion): his head is turned to the hall.
export const ONLOOKER_STILL = 12;

// What stands on the sill in front of the glass where they look in: the right side of the scale, as an outline.
// He is on the street and the scale is in the hall, so this part of the hall is drawn again over him.
export const SILL_FRONT = [[1500, 307], [1541, 321], [1520, 373], [1520, 390], [1541, 391], [1541, 400], [1543, 402], [1543, 422], [1500, 422]];

// He comes from behind the right post and goes back there, along the sill, so its edge keeps cutting him
// at the waist: this far, and he is out of sight.
const SILL = (bottomRight[1] - bottomLeft[1]) / (bottomRight[0] - bottomLeft[0]);
export const LEAN = { slide: [ONLOOKER_BOX[2], ONLOOKER_BOX[2] * SILL] };

// The top left corner of his pose: away 0 = looking in, 1 = hidden behind the post.
export function leanPose(away = 0) {
    const [x, y] = ONLOOKER_BOX, [dx, dy] = LEAN.slide;
    return [x + away * dx, y + away * dy];
}
