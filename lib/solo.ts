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
