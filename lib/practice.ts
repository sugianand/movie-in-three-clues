import {movies,activeMovieIds,matches} from './game.ts';
import type {Movie} from './movie-bank.ts';
import {survivalShareBody} from './survival.ts';

export const practicePools=[
 {value:'mixed',label:'Mixed movies'},
 {value:'indian',label:'Indian'},
 {value:'hollywood',label:'Hollywood'},
 {value:'tv',label:'TV shows'},
] as const;
export const practiceEras=[
 {value:'all',label:'All years'},
 {value:'classic',label:'Before 2010'},
 {value:'modern',label:'2010 onward'},
] as const;
export const practiceLengths=[{value:5,label:'5 rounds'},{value:10,label:'10 rounds'},{value:0,label:'Endless'}] as const;
export type PracticePool=typeof practicePools[number]['value'];
export type PracticeEra=typeof practiceEras[number]['value'];
export type PracticeLength=0|5|10;
/** `points` is everything the round scored; `bonus` is the Poster Peek part of it (already included in points). */
export type PracticeRound={title:string;year:number;language:string;points:number;solvedOn:number|0;bonus?:number};
export const practiceStorageKey='three-clues-practice-v1';
export const clueMaxPoints=[300,200,100] as const;

/** Indices into the movie bank for the chosen pool and era. Mixed means movies only (no TV). */
export function poolIndices(pool:PracticePool,era:PracticeEra,only?:(i:number)=>boolean):number[]{
 return activeMovieIds.filter(i=>{
  if(only&&!only(i))return false;
  const m=movies[i];
  if(pool==='mixed'?m.region==='tv':m.region!==pool)return false;
  return era==='all'||(era==='classic'?m.year<2010:m.year>=2010);
 });
}
export function poolCount(pool:PracticePool,era:PracticeEra,only?:(i:number)=>boolean){return poolIndices(pool,era,only).length;}

/** Fisher-Yates; pass a seeded rng in tests. */
export function shuffle<T>(items:readonly T[],rng:()=>number=Math.random):T[]{
 const out=[...items];
 for(let i=out.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
 return out;
}
/** A deck never repeats a title. Endless (0) uses the whole pool; a run is capped by the pool size. */
export function buildDeck(pool:PracticePool,era:PracticeEra,length:PracticeLength,rng:()=>number=Math.random,only?:(i:number)=>boolean):number[]{
 const unique=new Set<string>(),ids:number[]=[];
 for(const i of poolIndices(pool,era,only)){if(!unique.has(movies[i].title)){unique.add(movies[i].title);ids.push(i);}}
 const deck=shuffle(ids,rng);
 return length===0?deck:deck.slice(0,length);
}
export function runLength(deck:number[],length:PracticeLength){return length===0?deck.length:Math.min(length,deck.length);}

export function pointsForClue(clue:number){return clueMaxPoints[clue]??0;}
export type GuessOutcome={solved:boolean;points:number;done:boolean;nextClue:number};
/** One guess per clue: a correct guess scores for that clue; a wrong guess reveals the next, or ends the round on clue 3. */
export function resolveGuess(clue:number,correct:boolean):GuessOutcome{
 if(correct)return {solved:true,points:pointsForClue(clue),done:true,nextClue:clue};
 return clue>=2?{solved:false,points:0,done:true,nextClue:2}:{solved:false,points:0,done:false,nextClue:clue+1};
}
export function guessMatches(guess:string,movie:Movie){return !!guess.trim()&&matches(guess,movie);}

export type RunSummary={total:number;solved:number;bestStreak:number;rounds:number;bonus?:number};
export function summarize(rounds:PracticeRound[]):RunSummary{
 const bonus=rounds.reduce((s,r)=>s+(r.bonus??0),0);
 let streak=0,best=0;
 for(const r of rounds){streak=r.points>0?streak+1:0;best=Math.max(best,streak);}
 return {total:rounds.reduce((s,r)=>s+r.points,0),solved:rounds.filter(r=>r.points>0).length,bestStreak:best,rounds:rounds.length,...(bonus>0?{bonus}:{})};
}
export function currentStreak(rounds:PracticeRound[]){let n=0;for(let i=rounds.length-1;i>=0&&rounds[i].points>0;i--)n++;return n;}

export type PracticeBest={score:number;streak:number;solved:number};
export type PracticeMode='classic'|'blitz'|'survival';
export const practiceModes=[{value:'classic',label:'Classic'},{value:'blitz',label:'Blitz'},{value:'survival',label:'Survival'}] as const;
/** Classic bests stay at the top level (the original v1 shape); Blitz bests live under `blitz`. Old saves have no `blitz` key and still load. */
export type PracticeBests=Partial<Record<PracticePool,PracticeBest>>&{blitz?:Partial<Record<PracticePool,PracticeBest>>;survival?:Partial<Record<PracticePool,PracticeBest>>;
 /** Poster Peek runs keep their own bests per mode (the score includes bonus points). */
 peek?:{classic?:PoolBests;blitz?:PoolBests;survival?:PoolBests}};
type PoolBests=Partial<Record<PracticePool,PracticeBest>>;
function cleanBest(value:unknown):PracticeBest|undefined{
 const b=value as Record<string,number>|null;
 return b&&typeof b==='object'&&Number.isFinite(b.score)&&b.score>=0?{score:b.score|0,streak:Math.max(0,b.streak|0),solved:Math.max(0,b.solved|0)}:undefined;
}
export function parseBests(raw:string|null|undefined):PracticeBests{
 try{
  const data=JSON.parse(raw||'{}'),out:PracticeBests={};
  if(!data||typeof data!=='object')return {};
  const blitz:Partial<Record<PracticePool,PracticeBest>>={},survival:Partial<Record<PracticePool,PracticeBest>>={};
  for(const {value} of practicePools){
   const c=cleanBest(data[value]);if(c)out[value]=c;
   const b=data.blitz&&typeof data.blitz==='object'?cleanBest(data.blitz[value]):undefined;if(b)blitz[value]=b;
   const sv=data.survival&&typeof data.survival==='object'?cleanBest(data.survival[value]):undefined;if(sv)survival[value]=sv;
  }
  if(Object.keys(blitz).length)out.blitz=blitz;
  if(Object.keys(survival).length)out.survival=survival;
  const peek:NonNullable<PracticeBests['peek']>={};
  if(data.peek&&typeof data.peek==='object')for(const m of ['classic','blitz','survival'] as const){
   const src=data.peek[m];if(!src||typeof src!=='object')continue;
   const pb:PoolBests={};for(const {value} of practicePools){const c=cleanBest(src[value]);if(c)pb[value]=c;}
   if(Object.keys(pb).length)peek[m]=pb;
  }
  if(Object.keys(peek).length)out.peek=peek;
  return out;
 }catch{return {};}
}
export function bestFor(bests:PracticeBests,pool:PracticePool,mode:PracticeMode='classic',peek=false):PracticeBest|undefined{
 if(peek)return bests.peek?.[mode]?.[pool];
 return mode==='blitz'?bests.blitz?.[pool]:mode==='survival'?bests.survival?.[pool]:bests[pool];
}
/** "New best" needs a score above the stored one; the first scoring run in a pool counts, a zero never does. */
export function updateBest(bests:PracticeBests,pool:PracticePool,run:RunSummary,mode:PracticeMode='classic',peek=false):{bests:PracticeBests;isNew:boolean;previous:number}{
 const old=bestFor(bests,pool,mode,peek),previous=old?.score??0,isNew=run.total>previous;
 const next:PracticeBest={score:Math.max(previous,run.total),streak:Math.max(old?.streak??0,run.bestStreak),solved:Math.max(old?.solved??0,run.solved)};
 if(peek)return {bests:{...bests,peek:{...bests.peek,[mode]:{...bests.peek?.[mode],[pool]:next}}},isNew,previous};
 return {bests:mode==='blitz'?{...bests,blitz:{...bests.blitz,[pool]:next}}:mode==='survival'?{...bests,survival:{...bests.survival,[pool]:next}}:{...bests,[pool]:next},isNew,previous};
}
export function readBests(storage:Pick<Storage,'getItem'>|undefined){try{return parseBests(storage?.getItem(practiceStorageKey));}catch{return {};}}
export function writeBests(storage:Pick<Storage,'setItem'>|undefined,bests:PracticeBests){try{storage?.setItem(practiceStorageKey,JSON.stringify(bests));return true;}catch{return false;}}

/* Blitz: one countdown for the whole run. Remaining time is derived from a start timestamp and an injected clock, never from counting ticks. */
export const blitzDurationMs=90_000;
export const blitzUrgentMs=10_000;
export const blitzFlashMs={solved:800,missed:1400} as const;
export function blitzRemainingMs(startedAt:number,now:number,duration:number=blitzDurationMs){return Math.max(0,Math.min(duration,startedAt+duration-now));}
export function blitzExpired(startedAt:number,now:number,duration:number=blitzDurationMs){return blitzRemainingMs(startedAt,now,duration)<=0;}
export function blitzUrgent(remainingMs:number){return remainingMs>0&&remainingMs<=blitzUrgentMs;}
/** m:ss, rounding up so the clock shows 0:00 only when time is truly out. */
export function formatClock(ms:number){const t=Math.ceil(Math.max(0,ms)/1000);return `${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`;}
/** A Blitz round that finishes after the deadline does not count. Returns the rounds that score. */
export function blitzScoredRounds(rounds:{round:PracticeRound;finishedAt:number}[],startedAt:number,duration:number=blitzDurationMs):PracticeRound[]{
 return rounds.filter(r=>r.finishedAt<=startedAt+duration).map(r=>r.round);
}
/** Blitz uses the same one-guess-per-clue rules; a miss on clue 3 (or skipping it) moves straight on to the next title. */
export function blitzFlashFor(round:PracticeRound){return round.points>0?blitzFlashMs.solved:blitzFlashMs.missed;}

export const shareUrl='https://movie-in-three-clues.vercel.app/?practice=1';
/** 🟩 clue 1, 🟨 clue 2, 🟧 clue 3, ⬛ missed. */
export function shareSquare(round:Pick<PracticeRound,'points'|'solvedOn'>){return round.points>0?(['🟩','🟨','🟧'][round.solvedOn-1]??'🟧'):'⬛';}
/** Spoiler-free: no titles, only the outcome of each round. */
export function buildShareText(mode:PracticeMode,pool:PracticePool,rounds:PracticeRound[],url:string=shareUrl,peek=false){
 const s=summarize(rounds),label=practicePools.find(p=>p.value===pool)?.label??'',mark=peek?' 🖼️':'';
 if(mode==='survival')return `Three Clues · Solo Practice (Survival${mark} · ${label})\n${survivalShareBody(rounds)}\n${url}`;
 const squares=rounds.length?rounds.map(shareSquare).join(''):'⬛';
 return `Three Clues · Solo Practice (${mode==='blitz'?'Blitz':'Classic'}${mark} · ${label})\n${squares} ${s.total} pts${peek&&s.bonus?` (incl. ${s.bonus} Peek bonus)`:''} · ${s.solved}/${s.rounds} solved\n${url}`;
}
