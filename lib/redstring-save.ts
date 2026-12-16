// Red String's numbers and its saved progress. Kept apart from redstring.ts so the Daily Four strip can read a save without loading the movie bank.
export const rsGroups=4,rsGroupSize=4,rsHearts=4,rsMaxClues=3;
export const rsGroupPoints=200,rsHeartPoints=50,rsClueCost=75;
export const rsMaxPoints=rsGroups*rsGroupPoints+rsHearts*rsHeartPoints;
export const rsStorageKey='three-clues-string-v1';
export const rsLevels=[
 {value:'stars',label:'Big names',hint:'Household names with a long list of hits'},
 {value:'deep',label:'Deep cuts',hint:'Trickier links, for people who read the credits'},
] as const;
export type RsLevel=typeof rsLevels[number]['value'];

/* ---------- Saved progress (this browser only) ---------- */
export type RsSave={bests:Partial<Record<RsLevel,number>>;daily?:{day:string;tries:number[][];clues:number[]};streak:{days:number;last:string}};
const whole=(v:unknown,max=1e6)=>typeof v==='number'&&Number.isFinite(v)&&v>0?Math.min(max,Math.floor(v)):0;
const isDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v);
const isId=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=0;
export function parseRsSave(raw:string|null|undefined):RsSave{
 const out:RsSave={bests:{},streak:{days:0,last:''}};
 try{
  const d=JSON.parse(raw||'{}');if(!d||typeof d!=='object')return out;
  for(const {value} of rsLevels){const b=whole(d.bests?.[value],rsMaxPoints);if(b)out.bests[value]=b;}
  if(isDay(d.daily?.day)&&Array.isArray(d.daily.tries))out.daily={day:d.daily.day,
   tries:d.daily.tries.filter((t:unknown)=>Array.isArray(t)&&t.length===rsGroupSize&&t.every(isId)).slice(0,rsHearts+rsGroups),
   clues:(Array.isArray(d.daily.clues)?d.daily.clues:[]).filter((c:unknown)=>isId(c)&&c<rsGroups).slice(0,rsMaxClues)};
  if(isDay(d.streak?.last))out.streak={days:whole(d.streak.days),last:d.streak.last};
 }catch{}
 return out;
}
