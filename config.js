// Confirmed Google reviews page: 500 Restaurant, Pětistovka, Na Valech 16, Praha 6.
export const REVIEW_URL = 'https://search.google.com/local/reviews?placeid=ChIJ406Sfd-UC0cRLacmMMUBfk4';

// Only guests sitting in the restaurant are asked for a review at the end of a shift. The game cannot know where
// the player is; it knows which address was opened. The QR code on the tables leads to the game with this mark in
// its address (…/?restaurace); opened from the website, at home, the address has no mark.
export const VISIT_MARK = 'restaurace';
// search: the page's own location.search.
export function atRestaurant(search = '') {
    return new URLSearchParams(search).has(VISIT_MARK);
}

// Balance of one shift. Change the numbers here; the rules in engine.js read them and need no edits.
// Times are in seconds unless the name says otherwise.
export const BALANCE = {
    shiftSeconds: 450,
    // Goals shown on the result screen.
    targetTables: 8,            // served parties needed for the first star
    tipStar: 100,               // Kč of tips needed for the second star

    // Guests at one table.
    guestsMin: 2,
    guestsMax: 3,               // a table never seats more than its own `seats` in engine.js

    // Orders during one visit, the first one included.
    ordersMin: 1,
    ordersMax: 3,
    secondOrderChance: .55,     // a party asks for a second round
    thirdOrderChance: .35,      // a party that had two rounds asks for a third
    reorderDelayMin: 4,         // pause between finishing one round and asking for the next
    reorderDelayMax: 10,
    reorderWhenQueue: .4,       // repeat orders are this much less likely while guests wait at the door…
    reorderWhenBehind: .5,      // …and while the served tables lag behind the pace needed for the target
    orderItemsMax: 4,           // most items in one order

    // New guests.
    arrivalIntervalMin: 14,     // between two parties when one table is free;
    arrivalIntervalMax: 24,     // shorter with an emptier hall, longer with a full one
    queueLimit: 2,              // parties that may wait at the door
    queuePatience: 40,          // how long they wait there before leaving

    // End of the shift: an order is offered only if it can be prepared, served, enjoyed and paid
    // before closing with this many seconds to spare.
    closingReserve: 6,
    lastCallSeconds: 100,       // the final stretch: guests come faster and order another round more readily
    lastCallArrivalFactor: .5,
    lastCallReorderChance: .75,
    stepSeconds: 4,             // one errand of the waiter (walk and act), used by that estimate

    // Pace of a visit.
    choosingSeconds: 5,
    eatSeconds: 15,             // a round with food
    drinkSeconds: 8,            // a round of drinks only
    patienceGrace: 10,          // guests wait this long for the waiter before their mood drops…
    moodDropPerSecond: 2,       // …and then it drops this fast, from 100 down to nothing
    waveAfterShare: .5,         // they start waving at him once this share of that whole wait is over

    // Bar.
    panicDelayMs: 10000,        // the barman stays calm this long after an order is taken
    trayCapacity: 3,
    counterSlots: 5,

    // The onlookers at the window. They change nothing in the shift.
    onlookerEvery: 30,          // one of them leans in from the corner of the window this often…
    onlookerStay: 2             // …and looks into the hall for this long
};
