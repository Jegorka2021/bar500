// Size of the hall; every touch is converted to these coordinates.
export const HALL = { width: 1813, height: 777 };
// The picture the game draws: the same hall with the room painted on above it and at its sides, so that a
// screen of any proportions is covered and no bars are left. The hall lies in it at (x, y), down to the bottom.
export const PICTURE = { width: 2400, height: 1600, x: 294, y: 823 };
// On screens wider than the hall only its top (the mezzanine) may be cut, at most this much; the Fiat starts below it.
export const MAX_TOP_CROP = 72;

// Where the hall lies on a screen of this size: hall point (x, y) appears at (left + x * scale, top + y * scale).
// The hall is always visible in its whole width, with all four tables, and stands on the bottom of the screen.
// A taller screen (tablet, monitor) shows the room above it, a very wide phone the walls beside it.
export function fitHall(width, height) {
    let scale = Math.min(width / HALL.width, height / (HALL.height - MAX_TOP_CROP));
    // Only where even the painted margins end (a nearly square or an extremely wide screen) the picture
    // simply covers the screen.
    const side = Math.min(PICTURE.x, PICTURE.width - PICTURE.x - HALL.width);
    scale = Math.max(scale, width / (HALL.width + 2 * side), height / PICTURE.height);
    return { scale, left: (width - HALL.width * scale) / 2, top: height - HALL.height * scale };
}

// Convert a pointer position to hall coordinates; rect is the canvas box on the page.
export function gamePoint(clientX, clientY, rect) {
    const { scale, left, top } = fitHall(rect.width, rect.height);
    return { x: (clientX - rect.left - left) / scale, y: (clientY - rect.top - top) / scale };
}
