// The XP price of a poster pack. Kept apart from packs.ts so the header can use it without loading the card catalog.

/** One pack for every 150 XP, whichever mode it came from. */
export const pkXp=150;
const packsAt=(xp:number)=>Math.floor((Number.isFinite(xp)?Math.max(0,xp):0)/pkXp);
/** How many packs an award of `gained` XP just paid for. */
export const packsEarned=(xpAfter:number,gained:number)=>Math.max(0,packsAt(xpAfter)-packsAt(xpAfter-Math.max(0,gained)));
