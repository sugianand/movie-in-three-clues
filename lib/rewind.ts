// Rewind: drop movie posters onto a growing timeline, oldest to newest. Pure rules only (no DOM, no clock),
// so the same seed always deals the same reel: that is what makes the Daily Reel and challenge links fair.
import {practicePools,shuffle,type PracticePool} from './practice.ts';
import type {ShareCardData} from './share-card.ts';

export type RewindKind='daily'|'endless';
export type RewindMark='start'|'hit'|'miss';
export type RewindCard={id:number;year:number;mark:RewindMark};
export type RewindRun={
 kind:RewindKind;pool:PracticePool;seed:string;
 deck:number[];        // deck[0] is the opening card, already on the timeline
 pos:number;           // index in deck of the poster in hand
 line:RewindCard[];    // always sorted by year
 marks:boolean[];points:number;streak:number;bestStreak:number;hearts:number;gain:number;
 lastSlot:number;      // where the last poster landed on the timeline
 state:'placing'|'placed'|'over';
};
type YearOf=(id:number)=>number;

/** Posters to place in a Daily Reel (the opening card is extra). */
export const rewindDailyCards=10;
export const rewindMaxHearts=3;
export const rewindStorageKey='three-clues-rewind-v1';
export const rewindUrl='https://movie-in-three-clues.vercel.app/?rewind=';
const dayMs=86_400_000,firstDaily=Date.UTC(2026,11,15);

/* ---------- Seeded deals ---------- */
/** Small string-seeded PRNG (FNV-1a hash into mulberry32). Not for anything secret. */
export function seededRng(seed:string):()=>number{
 let h=2166136261;
 for(let i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619);}
 return()=>{h=(h+0x6d2b79f5)|0;let t=Math.imul(h^(h>>>15),1|h);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
}
/** Smallest allowed distance in years to any poster already dealt: wide at first, then anything goes. */
export const rewindGap=(index:number)=>[0,8,5,4,3,3,2,2,1,1][index]??0;
/** Deals a reel that starts easy (years far apart) and tightens. `ids` must be in a stable order. */
export function buildReel(ids:readonly number[],yearOf:YearOf,seed:string,size=Infinity):number[]{
 const rest=shuffle(ids,seededRng(seed)),out:number[]=[];
 while(rest.length&&out.length<size){
  let pick=-1;
  for(let gap=rewindGap(out.length);pick<0&&gap>=0;gap--)pick=rest.findIndex(id=>out.length===0||gap===0||out.every(o=>Math.abs(yearOf(o)-yearOf(id))>=gap));
  out.push(...rest.splice(Math.max(0,pick),1));
 }
 return out;
}

/* ---------- Rules ---------- */
/** Posters from the same year can go on either side of each other. */
export function slotFits(line:readonly Pick<RewindCard,'year'>[],slot:number,year:number){
 return slot>=0&&slot<=line.length&&(slot===0||line[slot-1].year<=year)&&(slot===line.length||year<=line[slot].year);
}
export function trueSlot(line:readonly Pick<RewindCard,'year'>[],year:number){
 const i=line.findIndex(c=>c.year>year);return i<0?line.length:i;
}
/** 100 a poster, plus 20 for each one in a row before it, up to 200. */
export const rewindPoints=(streak:number)=>100+Math.min(5,Math.max(0,Math.floor(streak)-1))*20;

export function startRun(kind:RewindKind,pool:PracticePool,seed:string,deck:number[],yearOf:YearOf):RewindRun{
 return {kind,pool,seed,deck,pos:1,line:deck.length?[{id:deck[0],year:yearOf(deck[0]),mark:'start'}]:[],marks:[],points:0,streak:0,bestStreak:0,hearts:rewindMaxHearts,gain:0,lastSlot:0,state:deck.length>1?'placing':'over'};
}
/** A wrong guess still puts the poster on the timeline, in its real place. Only Endless costs hearts. */
export function placeCard(run:RewindRun,slot:number,yearOf:YearOf):RewindRun{
 if(run.state!=='placing')return run;
 const id=run.deck[run.pos],year=yearOf(id),hit=slotFits(run.line,slot,year),at=hit?slot:trueSlot(run.line,year);
 const streak=hit?run.streak+1:0,gain=hit?rewindPoints(streak):0;
 return {...run,line:[...run.line.slice(0,at),{id,year,mark:hit?'hit':'miss'},...run.line.slice(at)],marks:[...run.marks,hit],points:run.points+gain,gain,streak,bestStreak:Math.max(run.bestStreak,streak),hearts:run.kind==='endless'&&!hit?run.hearts-1:run.hearts,lastSlot:at,state:'placed'};
}
export function dealNext(run:RewindRun):RewindRun{
 if(run.state!=='placed')return run;
 return run.hearts<=0||run.pos+1>=run.deck.length?{...run,state:'over'}:{...run,pos:run.pos+1,state:'placing'};
}
export const placedCount=(marks:readonly boolean[])=>marks.filter(Boolean).length;
/** Rebuilds a half-played or finished Daily Reel from its saved marks, so a refresh never grants a second try. */
export function replayDaily(seed:string,deck:number[],marks:readonly boolean[],yearOf:YearOf):RewindRun{
 let run=startRun('daily','mixed',seed,deck,yearOf);
 for(const hit of marks){
  if(run.state!=='placing')break;
  const year=yearOf(run.deck[run.pos]),right=trueSlot(run.line,year);
  // Any slot that does not fit replays a miss; one always exists unless every year matches.
  const wrong=run.line.findIndex((_,i)=>!slotFits(run.line,i,year));
  run=dealNext(placeCard(run,hit?right:wrong<0?run.line.length:wrong,yearOf));
 }
 return run;
}

/* ---------- Daily Reel ---------- */
export const rewindDay=(now:number)=>new Date(now).toISOString().slice(0,10);
export const rewindNumber=(day:string)=>Math.max(1,Math.round((Date.parse(`${day}T00:00:00Z`)-firstDaily)/dayMs)+1);
export const dailySeed=(day:string)=>`daily:${day}`;
export function untilNextReel(now:number){
 const mins=Math.max(1,Math.ceil((dayMs-now%dayMs)/60_000)),h=Math.floor(mins/60);
 return h?`${h}h ${mins%60}m`:`${mins}m`;
}

/* ---------- Saved progress (this browser only) ---------- */
export type RewindSave={bests:Partial<Record<PracticePool,number>>;daily?:{day:string;marks:boolean[]};streak:{days:number;last:string}};
const whole=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>0?Math.floor(v):0;
const isDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v);
export function parseRewindSave(raw:string|null|undefined):RewindSave{
 const out:RewindSave={bests:{},streak:{days:0,last:''}};
 try{
  const d=JSON.parse(raw||'{}');if(!d||typeof d!=='object')return out;
  for(const {value} of practicePools){const b=whole(d.bests?.[value]);if(b)out.bests[value]=b;}
  if(isDay(d.daily?.day)&&Array.isArray(d.daily.marks))out.daily={day:d.daily.day,marks:d.daily.marks.slice(0,rewindDailyCards).map((m:unknown)=>m===true)};
  if(isDay(d.streak?.last))out.streak={days:whole(d.streak.days),last:d.streak.last};
 }catch{}
 return out;
}
const dayBefore=(day:string)=>rewindDay(Date.parse(`${day}T00:00:00Z`)-dayMs);
/** Days in a row with a finished Daily Reel; still alive today if yesterday was played. */
export const liveStreak=(s:RewindSave['streak'],today:string)=>s.last===today||s.last===dayBefore(today)?s.days:0;
export function saveDailyMarks(save:RewindSave,day:string,marks:boolean[],finished:boolean):RewindSave{
 const streak=finished&&save.streak.last!==day?{days:liveStreak(save.streak,day)+1,last:day}:save.streak;
 return {...save,daily:{day,marks},streak};
}
export function saveEndless(save:RewindSave,pool:PracticePool,points:number):{save:RewindSave;isBest:boolean}{
 const isBest=points>(save.bests[pool]??0);
 return {save:isBest?{...save,bests:{...save.bests,[pool]:points}}:save,isBest};
}

/* ---------- Challenge links and sharing ---------- */
export type RewindChallenge={pool:PracticePool;seed:string;target:number};
/** `?rewind=hollywood.k3f9a2.1240`: same pool, same seed, a score to beat. Anything malformed is ignored. */
export function parseChallenge(value:string|null|undefined):RewindChallenge|null{
 const m=/^([a-z]+)\.([a-z0-9]{4,12})\.(\d{1,6})$/.exec(value??'');
 const pool=m&&practicePools.find(p=>p.value===m[1])?.value;
 return m&&pool?{pool,seed:m[2],target:Number(m[3])}:null;
}
export const challengeUrl=(c:RewindChallenge)=>`${rewindUrl}${c.pool}.${c.seed}.${c.target}`;
export const newSeed=(rng:()=>number=Math.random)=>Array.from({length:7},()=>'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(rng()*32)]).join('');

const maxSquares=30;
/** Spoiler-free: marks only, no titles or years. */
export function rewindShareText(run:Pick<RewindRun,'kind'|'pool'|'seed'|'marks'|'points'>,day:string){
 const n=placedCount(run.marks),cut=Math.max(0,run.marks.length-maxSquares);
 const squares=(cut?'…':'')+run.marks.slice(cut).map(m=>m?'🟩':'🟥').join('');
 return run.kind==='daily'
  ?`Three Clues · Daily Rewind #${rewindNumber(day)} ⏪\n${squares} ${n}/${run.marks.length} · ${run.points} pts\n${rewindUrl}1`
  :`Three Clues · Rewind ⏪ ${n} ${n===1?'poster':'posters'} placed\n${squares} ${run.points} pts\nSame reel, your turn: ${challengeUrl({pool:run.pool,seed:run.seed,target:run.points})}`;
}
export function rewindCardData(run:Pick<RewindRun,'kind'|'pool'|'marks'|'points'|'bestStreak'>,day:string,isBest:boolean):ShareCardData{
 const n=placedCount(run.marks);
 return {kind:'rewind',mode:run.kind==='daily'?'DAILY REWIND':'REWIND',subtitle:run.kind==='daily'?`Reel #${rewindNumber(day)} · ${day}`:`Endless · ${practicePools.find(p=>p.value===run.pool)?.label??''}`,
  score:run.points,scoreLabel:'POINTS',cells:run.marks.length?run.marks.map(m=>m?'placed':'miss'):['miss'],
  stats:[{label:'PLACED',value:run.kind==='daily'?`${n}/${run.marks.length}`:String(n)},{label:'BEST STREAK',value:String(run.bestStreak)}],
  badge:isBest&&run.points>0?'NEW PERSONAL BEST':undefined,gridTitle:'POSTER BY POSTER',legend:[['placed','RIGHT SPOT'],['miss','MISS']],tagline:'Which came out first?'};
}
