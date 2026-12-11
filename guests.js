// Guests of every table, painted straight into the hall picture with Higgsfield (Seedream 5.5) and cut out of it
// again as the difference to the empty hall. That is why they sit on the very chairs of the picture:
// chair backs, table edges and tableware overlap them exactly as painted.
// One strip per table and party size (assets/guests/t<table>-<size>.webp) holds three frames side by side:
// resting, gesturing while talking, and drinking a beer.
// Value: [hall x, hall y, frame width, frame height].
export const GUESTS = {
    '1-2': [301, 424, 323, 233],
    '1-3': [311, 429, 313, 243],
    '2-2': [1192, 442, 398, 225],
    '2-3': [1194, 437, 384, 230],
    '3-2': [131, 555, 490, 222],
    '3-3': [128, 519, 468, 258],
    '4-2': [1241, 558, 484, 219],
    '4-3': [1254, 555, 451, 222]
};
export const GUEST_SIZES = [2, 3];
// The strip for a party: tables hold casts of two and of three.
export function guestKey(tableId, size) {
    return `${tableId}-${Math.max(GUEST_SIZES[0], Math.min(GUEST_SIZES.at(-1), size))}`;
}
