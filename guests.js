// Guests of every table, painted by Higgsfield (Nano Banana 3) straight into the hall picture and cut out of it
// again as the difference to the empty hall. That is why they sit on the very chairs of the picture: chair backs,
// table edges and tableware overlap them exactly as painted.
// They are drawn like the game's own characters, Vašek and Roman: realistic pixel art — real adult faces with
// wrinkles and stubble, small eyes, painted shading, visible square pixels (two sheet pixels, about 1.33 hall
// pixels, the size of the pixels of Vašek's own sprite), checkerboard dithering where the shading changes and a
// thin dark contour. Higgsfield paints them as soft realistic people; the pixels, the palette (about forty colours
// per party), the dithering and the contour are added afterwards, and the sheets are stored without loss.
// They never look at the player: they talk with each other, look at the waiter, worry while their order is on
// its way and are happy once it has arrived.
// One sheet per table and party size (assets/guests/t<table>-<size>.webp) holds nine frames, three in a row,
// in the order of GUEST_FRAME (animations.js): talk, chat, waiter / call, worry, fret / happy, cheer, joy.
// Value: [hall x, hall y, frame width, frame height] in hall pixels.
export const GUESTS = {
    '1-2': [317, 427, 306, 246],
    '1-3': [315, 438, 310, 234],
    '2-2': [1211, 435, 332, 232],
    '2-3': [1210, 438, 358, 230],
    '3-2': [160, 555, 390, 222],
    '3-3': [159, 543, 402, 234],
    '4-2': [1341, 537, 352, 240],
    '4-3': [1262, 531, 488, 246]
};
// The sheets hold this many picture pixels per hall pixel (frame sizes are even, so a frame is whole pixels).
export const GUEST_SCALE = 1.5;
// Frames in a row of a sheet.
export const GUEST_COLUMNS = 3;
export const GUEST_SIZES = [2, 3];
// The sheet for a party: tables hold casts of two and of three.
export function guestKey(tableId, size) {
    return `${tableId}-${Math.max(GUEST_SIZES[0], Math.min(GUEST_SIZES.at(-1), size))}`;
}
