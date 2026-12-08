// Size of the hall picture; every touch is converted to these coordinates.
export const HALL = { width: 1813, height: 777 };
// On screens wider than the picture only its top (mezzanine and ceiling) may be cut, at most this much;
// the Fiat starts below it. Beyond that the hall gets thin black bars at the sides instead.
export const MAX_TOP_CROP = 72;

// Where the hall lies on a screen of this size: hall point (x, y) appears at (left + x * scale, top + y * scale).
export function fitHall(width, height) {
    let scale = Math.max(width / HALL.width, height / HALL.height);
    if (HALL.height - height / scale > MAX_TOP_CROP) scale = height / (HALL.height - MAX_TOP_CROP);
    return { scale, left: (width - HALL.width * scale) / 2, top: height - HALL.height * scale };
}

// Convert a pointer position to hall coordinates; rect is the canvas box on the page.
export function gamePoint(clientX, clientY, rect) {
    const { scale, left, top } = fitHall(rect.width, rect.height);
    return { x: (clientX - rect.left - left) / scale, y: (clientY - rect.top - top) / scale };
}
