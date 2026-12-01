import {movies,activeMovieIds,matches} from './game.ts';
import type {Movie} from './movie-bank.ts';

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
export type PracticeRound={title:string;year:number;language:string;points:number;solvedOn:number|0};
export const practiceStorageKey='three-clues-practice-v1';
export const clueMaxPoints=[300,200,100] as const;

/** Indices into the movie bank for the chosen pool and era. Mixed means movies only (no TV). */
export function poolIndices(pool:PracticePool,era:PracticeEra):number[]{
 return activeMovieIds.filter(i=>{
  const m=movies[i];
  if(pool==='mixed'?m.region==='tv':m.region!==pool)return false;
  return era==='all'||(era==='classic'?m.year<2010:m.year>=2010);
 });
}
export function poolCount(pool:PracticePool,era:PracticeEra){return poolIndices(pool,era).length;}

/** Fisher-Yates; pass a seeded rng in tests. */
export function shuffle<T>(items:readonly T[],rng:()=>number=Math.random):T[]{
 const out=[...items];
 for(let i=out.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
 return out;
}
/** A deck never repeats a title. Endless (0) uses the whole pool; a run is capped by the pool size. */
export function buildDeck(pool:PracticePool,era:PracticeEra,length:PracticeLength,rng:()=>number=Math.random):number[]{
 const unique=new Set<string>(),ids:number[]=[];
 for(const i of poolIndices(pool,era)){if(!unique.has(movies[i].title)){unique.add(movies[i].title);ids.push(i);}}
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

export type RunSummary={total:number;solved:number;bestStreak:number;rounds:number};
export function summarize(rounds:PracticeRound[]):RunSummary{
 let streak=0,best=0;
 for(const r of rounds){streak=r.points>0?streak+1:0;best=Math.max(best,streak);}
 return {total:rounds.reduce((s,r)=>s+r.points,0),solved:rounds.filter(r=>r.points>0).length,bestStreak:best,rounds:rounds.length};
}
export function currentStreak(rounds:PracticeRound[]){let n=0;for(let i=rounds.length-1;i>=0&&rounds[i].points>0;i--)n++;return n;}

export type PracticeBest={score:number;streak:number;solved:number};
export type PracticeBests=Partial<Record<PracticePool,PracticeBest>>;
export function parseBests(raw:string|null|undefined):PracticeBests{
 try{
  const data=JSON.parse(raw||'{}'),out:PracticeBests={};
  if(!data||typeof data!=='object')return {};
  for(const {value} of practicePools){
   const b=data[value];
   if(b&&Number.isFinite(b.score)&&b.score>=0)out[value]={score:b.score|0,streak:Math.max(0,b.streak|0),solved:Math.max(0,b.solved|0)};
  }
  return out;
 }catch{return {};}
}
/** "New best" needs a score above the stored one; the first scoring run in a pool counts, a zero never does. */
export function updateBest(bests:PracticeBests,pool:PracticePool,run:RunSummary):{bests:PracticeBests;isNew:boolean;previous:number}{
 const old=bests[pool],previous=old?.score??0,isNew=run.total>previous;
 const next:PracticeBest={score:Math.max(previous,run.total),streak:Math.max(old?.streak??0,run.bestStreak),solved:Math.max(old?.solved??0,run.solved)};
 return {bests:{...bests,[pool]:next},isNew,previous};
}
export function readBests(storage:Pick<Storage,'getItem'>|undefined){try{return parseBests(storage?.getItem(practiceStorageKey));}catch{return {};}}
export function writeBests(storage:Pick<Storage,'setItem'>|undefined,bests:PracticeBests){try{storage?.setItem(practiceStorageKey,JSON.stringify(bests));return true;}catch{return false;}}
