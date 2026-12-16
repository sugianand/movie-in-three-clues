// The four movie pools and the deck shuffle. Kept apart from practice.ts so the home page can use them without loading the movie bank.
export const practicePools=[
 {value:'mixed',label:'Mixed movies'},
 {value:'indian',label:'Indian'},
 {value:'hollywood',label:'Hollywood'},
 {value:'tv',label:'TV shows'},
] as const;
export type PracticePool=typeof practicePools[number]['value'];

/** Fisher-Yates; pass a seeded rng in tests. */
export function shuffle<T>(items:readonly T[],rng:()=>number=Math.random):T[]{
 const out=[...items];
 for(let i=out.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
 return out;
}
