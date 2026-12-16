// The play diary: how often each game was finished, at what hour, and on which days. It is what End Credits plays back.
// Only counts are kept, only in this browser. Titles and guesses never reach it.
import {channelOfEvent,type ChannelId} from './channels.ts';
import type {ProgressEvent,ProgressionState} from './progression.ts';

export const diaryKey='three-clues-diary-v1';
export type GameId=ChannelId|'five';
/** Order matters: End Credits links list their counts in it, so only ever add to the end. */
export const gameIds:readonly GameId[]=['rooms','claw','scroll','cut','box','main','read','string','faceoff','scratch','cap','rewind','daily','practice','five','tic','warm','beat','fuse','seen','hop','take','jump'];
export type Diary={v:1;since:number;games:Partial<Record<GameId,number>>;hours:number[];days:string[];right:number};

const maxDays=366,most=1e6;
const whole=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>0?Math.min(most,Math.floor(n)):0;
export const emptyDiary=(since=0):Diary=>({v:1,since,games:{},hours:Array(24).fill(0),days:[],right:0});
const dayOf=(at:number)=>{const d=new Date(at);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const isDay=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);
const withDay=(days:readonly string[],day:string)=>days.includes(day)?[...days]:[...days,day].sort().slice(-maxDays);

/** Null when there is no diary yet, so the caller can start one from the progress log. */
export function parseDiary(raw:string|null|undefined):Diary|null{
 try{
  const d=JSON.parse(raw||'null');if(!d||typeof d!=='object')return null;
  const out=emptyDiary(whole(d.since)&&Math.floor(d.since));
  for(const id of gameIds){const n=whole(d.games?.[id]);if(n)out.games[id]=n;}
  if(Array.isArray(d.hours))out.hours=out.hours.map((_,i)=>whole(d.hours[i]));
  if(Array.isArray(d.days))out.days=[...new Set((d.days as unknown[]).filter(isDay))].sort().slice(-maxDays);
  out.right=whole(d.right);
  return out;
 }catch{return null;}
}

const byKind:Partial<Record<ProgressEvent['kind'],GameId>>={run:'practice',rewind:'rewind',cap:'cap',five:'five',scratch:'scratch',string:'string',faceoff:'faceoff',main:'main',read:'read',box:'box',cut:'cut',scroll:'scroll',claw:'claw',tic:'tic',warm:'warm',beat:'beat',fuse:'fuse',seen:'seen',hop:'hop',take:'take',jump:'jump',daily:'daily',match:'rooms'};
/** The finished game an event stands for. Single Practice rounds, sweeps and the second half of a Box Office tour are part of another game. */
export const gameOf=(e:Pick<ProgressEvent,'kind'|'id'>):GameId|null=>e.id.endsWith(':tour')?null:byKind[e.kind]??null;
export function rightIn(e:ProgressEvent):number{
 switch(e.kind){
  case 'round':return e.solvedOn>0?1:0;
  case 'daily':return e.score>0?1:0;
  case 'rewind':return whole(e.placed);
  case 'warm':case 'hop':return e.found?1:0;
  case 'cap':case 'scratch':case 'cut':case 'scroll':case 'claw':case 'tic':case 'take':case 'jump':return whole(e.hits);
  case 'string':return whole(e.groups);
  case 'main':return whole(e.titles);
  case 'five':case 'faceoff':case 'read':case 'box':case 'beat':case 'fuse':case 'seen':case 'match':return whole(e.solves);
  default:return 0; // a run is the sum of its rounds, and a sweep the sum of its dailies
 }
}
export function recordDiary(d:Diary,e:ProgressEvent):Diary{
 const at=Number.isFinite(e.at)?e.at:Date.now(),game=gameOf(e),out:Diary={...d,since:d.since||at,right:Math.min(most,d.right+rightIn(e)),days:withDay(d.days,dayOf(at))};
 if(game){out.games={...d.games,[game]:whole((d.games[game]??0)+1)};out.hours=d.hours.map((n,h)=>h===new Date(at).getHours()?n+1:n);}
 return out;
}

/** A first diary for someone who already played: rebuilt from the progress log, whose ids carry the game and usually the time. */
export function seedDiary(state:Pick<ProgressionState,'events'|'stats'>,now=Date.now()):Diary{
 const d=emptyDiary();
 for(const id of state.events){
  const at=Number(/(?:^[pr]|:)(1\d{12})(?=:|$)/.exec(id)?.[1]??0),day=/:(\d{4}-\d{2}-\d{2})$/.exec(id)?.[1];
  if(at>0&&at<=now){d.days=withDay(d.days,dayOf(at));d.since=d.since?Math.min(d.since,at):at;}else if(day)d.days=withDay(d.days,day);
  const game:GameId|null=id.startsWith('qf:')?'five':id.endsWith(':tour')||/^p\d/.test(id)?null:channelOfEvent(id);
  if(!game)continue;
  d.games[game]=(d.games[game]??0)+1;
  if(at>0&&at<=now)d.hours[new Date(at).getHours()]++;
 }
 // The log forgets old events; these totals do not.
 for(const [game,n] of [['rooms',state.stats.matches],['daily',state.stats.dailyPlayed],['practice',state.stats.practiceRuns]] as const)if(n>(d.games[game]??0))d.games[game]=n;
 d.right=state.stats.solves;
 return d;
}
export const readDiary=(store:Pick<Storage,'getItem'>|undefined,state:Pick<ProgressionState,'events'|'stats'>):Diary=>{
 let raw:string|null=null;try{raw=store?.getItem(diaryKey)??null;}catch{}
 return parseDiary(raw)??seedDiary(state);
};
