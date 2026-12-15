// The window onto the street, right of the bar, and who looks in through it. Everything is in hall pixels.

// The glass of the lower pane: an onlooker is drawn only inside it, so the sill and the frame hide the rest of him.
export const PANE = [[1426, 219], [1641, 185], [1641, 420.5], [1426, 392.5]];

// People on the street. picture: ONLOOKER_SCALE picture pixels per hall pixel; box: where the picture lies while
// he looks in, [x, y, width, height]. He comes up from under the sill and ducks back behind it: the box reaches
// below the pane, so only the head shows over the sill. The head takes the right end of the sill, which the hall
// picture keeps clear — nothing may stand there in front of the glass.
export const ONLOOKER_SCALE = 3;
export const ONLOOKERS = [
    { picture: 'assets/scene/onlooker.webp', box: [1562, 333, 82, 108] }
];
