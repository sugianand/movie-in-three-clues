import type {Hit,Section,Voice} from './types.ts';

/* Small helpers the tracks use to write their parts. Pure, so tests can read every note. */

/** Deterministic random numbers, so the same bar always humanizes the same way and tests stay repeatable. */
export function seeded(seed:number){
 let a=seed>>>0;
 return()=>{a=a+0x6d2b79f5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};
}

/** Where a bar sits in the song: which section, and how far into it. */
export function sectionAt(sections:readonly Section[],bar:number){
 const total=sections.reduce((s,x)=>s+x.bars,0),b=((bar%total)+total)%total;
 let start=0;
 for(const s of sections){if(b<start+s.bars)return {name:s.name,bar:b-start,bars:s.bars,last:b===start+s.bars-1};start+=s.bars;}
 return {name:sections[0].name,bar:0,bars:sections[0].bars,last:false};
}
export const songBars=(sections:readonly Section[])=>sections.reduce((s,x)=>s+x.bars,0);

/**
 * A drum line as sixteen characters: X loud, x normal, o ghost, r a 32nd-note roll, . rest.
 * Returns hits for one voice.
 */
export function steps(pattern:string,v:Voice,scale=1,extra?:Partial<Hit>):Hit[]{
 const out:Hit[]=[];
 for(let i=0;i<pattern.length;i++){
  const c=pattern[i];
  if(c==='X')out.push({at:i,v,vel:scale,len:1,...extra});
  else if(c==='x')out.push({at:i,v,vel:.72*scale,len:1,...extra});
  else if(c==='o')out.push({at:i,v,vel:.4*scale,len:1,...extra});
  else if(c==='r'){out.push({at:i,v,vel:.5*scale,len:.5,...extra});out.push({at:i+.5,v,vel:.42*scale,len:.5,...extra});}
 }
 return out;
}

/** A melody as [step, MIDI note, length in steps] triples. */
export function line(notes:readonly (readonly [number,number,number])[],v:Voice,vel=.8,extra?:Partial<Hit>):Hit[]{
 return notes.map(([at,n,len])=>({at,v,n,vel,len,...extra}));
}
/** A chord held for `len` steps from `at`. */
export function chord(notes:readonly number[],at:number,len:number,v:Voice,vel=.6,extra?:Partial<Hit>):Hit[]{
 return notes.map(n=>({at,v,n,vel,len,...extra}));
}
/** Nudges velocities a little so repeats do not sound machine-stamped. */
export function vary(hits:Hit[],rand:()=>number,amount=.12):Hit[]{
 return hits.map(h=>({...h,vel:Math.max(.05,Math.min(1,h.vel*(1-amount/2+rand()*amount)))}));
}
/** MIDI note from a key root, a scale and a scale degree (0-based, may be negative or past the octave). */
export function degree(rootMidi:number,scale:readonly number[],deg:number){
 const n=scale.length,oct=Math.floor(deg/n),i=((deg%n)+n)%n;
 return rootMidi+oct*12+scale[i];
}
