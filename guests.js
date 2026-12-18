// Guests of every table, painted straight into the hall picture with Higgsfield and cut out of it again as the
// difference to the empty hall. That is why they sit on the very chairs of the picture: chair backs, table edges
// and tableware overlap them exactly as painted. Seedream 5.5 set the poses; Nano Banana 3 then redrew the people
// in the style of the game's own characters (the staff on the menu poster): adult proportions, natural faces,
// painted shading — not a cartoon or anime look.
// Every guest is turned three-quarters towards the viewer: a face in pure profile loses its eyes and mouth
// at the size of the hall.
// One strip per table and party size (assets/guests/t<table>-<size>.webp) holds three frames side by side:
// resting, gesturing while talking, and drinking a beer.
// Value: [hall x, hall y, frame width, frame height] in hall pixels.
export const GUESTS = {
    '1-2': [290, 421, 339, 249],
    '1-3': [287, 427, 347, 256],
    '2-2': [1188, 432, 389, 246],
    '2-3': [1194, 432, 396, 246],
    '3-2': [131, 557, 454, 220],
    '3-3': [119, 524, 471, 253],
    '4-2': [1242, 532, 488, 245],
    '4-3': [1248, 532, 478, 245]
};
// The strips hold this many picture pixels per hall pixel, so faces stay sharp on large screens.
export const GUEST_SCALE = 2;
export const GUEST_SIZES = [2, 3];
// The strip for a party: tables hold casts of two and of three.
export function guestKey(tableId, size) {
    return `${tableId}-${Math.max(GUEST_SIZES[0], Math.min(GUEST_SIZES.at(-1), size))}`;
}
