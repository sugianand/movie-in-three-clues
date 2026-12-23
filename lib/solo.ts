// Pure rules for the solo screen: the remembered setup, near-miss hints and end-of-run highlights. Scoring lives in practice.ts.
import {practicePools,practiceEras,practiceLengths,type PracticeEra,type PracticeLength,type PracticeMode,type PracticePool} from './practice.ts';

export const soloSetupKey='three-clues-solo-setup-v1';
export type SoloSetup={mode:PracticeMode;pool:PracticePool;era:PracticeEra;length:PracticeLength;peek:boolean};
export const soloDefaults:SoloSetup={mode:'classic',pool:'mixed',era:'all',length:5,peek:false};
/** The last setup a player started, so one tap starts the same kind of run again. Anything unknown falls back to the default. */
export function parseSetup(raw:string|null|undefined):SoloSetup{
 try{
  const d=JSON.parse(raw||'{}')??{},has=(list:readonly {value:unknown}[],v:unknown)=>list.some(o=>o.value===v);
  return {
   mode:['classic','blitz','survival'].includes(d.mode)?d.mode:soloDefaults.mode,
   pool:has(practicePools,d.pool)?d.pool:soloDefaults.pool,
   era:has(practiceEras,d.era)?d.era:soloDefaults.era,
   length:has(practiceLengths,d.length)?d.length:soloDefaults.length,
   peek:d.peek===true,
  };
 }catch{return soloDefaults;}
}
export function setupSummary(s:SoloSetup){
 const pool=practicePools.find(p=>p.value===s.pool)!.label,era=practiceEras.find(e=>e.value===s.era)!.label;
 const length=s.mode==='classic'?practiceLengths.find(l=>l.value===s.length)!.label:'';
 return [pool,era,length,s.peek?'Poster Peek':''].filter(Boolean).join(' · ');
}

export type NearMiss='year'|'series'|'spelling';
export const nearMissText:Record<NearMiss,string>={year:'So close. Right name, check the year.',series:'So close. Right series, wrong title.',spelling:'So close. Check the spelling.'};
const words=(t:string)=>t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim().replace(/^(the|a|an) /,'').split(' ');
function distance(a:string,b:string){
 let row=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}
 return row[b.length];
}
/** Why a rejected guess was nearly right. Only ever call it for a guess the matcher has already turned down; it never changes the score. */
export function nearMiss(guess:string,movie:{title:string;year:number},titles:readonly string[]=[]):NearMiss|null{
 const year=/\((\d{4})\)\s*$/.exec(guess)?.[1],g=words(guess.replace(/\(\d{4}\)\s*$/,'')),t=words(movie.title),a=g.join(''),b=t.join('');
 if(!a)return null;
 if(a===b)return year&&Number(year)!==movie.year?'year':null;
 const [short,long]=g.length<=t.length?[g,t]:[t,g];
 const prefix=short.join('').length>=4&&short.every((w,i)=>long[i]===w);
 if(prefix||(g[0]===t[0]&&(g[0].length>=7||(g.length>1&&t.length>1&&g[1]===t[1]&&(g[0]+g[1]).length>=7))))return 'series';
 // A guess that is a real title of its own was not a slip of the keyboard.
 if(titles.some(x=>words(x).join('')===a))return null;
 return b.length>=5&&distance(a,b)<=Math.floor(b.length*.3)?'spelling':null;
}
export const verdicts=['Got away','Sniped it','Nailed it','Clutch'] as const;
export const solveTime=(ms:number)=>`${(Math.max(0,ms)/1000).toFixed(1)}s`;
/** Clue-1 solves and the quickest solve of a run. */
export function highlights(rounds:readonly {points:number;solvedOn:number;ms?:number}[]){
 const times=rounds.filter(r=>r.points>0&&r.ms!==undefined).map(r=>r.ms!);
 return {snipes:rounds.filter(r=>r.points>0&&r.solvedOn===1).length,fastestMs:times.length?Math.min(...times):null};
}
