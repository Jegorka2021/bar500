// Guests of every table, painted straight into the hall picture with Higgsfield (Seedream 5.5) and cut out of it
// again as the difference to the empty hall. That is why they sit on the very chairs of the picture:
// chair backs, table edges and tableware overlap them exactly as painted.
// Every guest is turned three-quarters towards the viewer: a face in pure profile loses its eyes and mouth
// at the size of the hall.
// One strip per table and party size (assets/guests/t<table>-<size>.webp) holds three frames side by side:
// resting, gesturing while talking, and drinking a beer.
// Value: [hall x, hall y, frame width, frame height] in hall pixels.
export const GUESTS = {
    '1-2': [290, 420, 340, 252],
    '1-3': [288, 427, 346, 245],
    '2-2': [1190, 434, 387, 233],
    '2-3': [1194, 434, 394, 233],
    '3-2': [133, 556, 450, 221],
    '3-3': [121, 524, 469, 253],
    '4-2': [1251, 534, 479, 243],
    '4-3': [1244, 533, 480, 244]
};
// The strips hold this many picture pixels per hall pixel, so faces stay sharp on large screens.
export const GUEST_SCALE = 2;
export const GUEST_SIZES = [2, 3];
// The strip for a party: tables hold casts of two and of three.
export function guestKey(tableId, size) {
    return `${tableId}-${Math.max(GUEST_SIZES[0], Math.min(GUEST_SIZES.at(-1), size))}`;
}
