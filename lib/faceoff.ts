// Face-Off: two players, one screen. Both read the same clues and race to tap the right title out of four.
// First right answer takes the round, a wrong tap locks you out of it. Pure rules only (no DOM, no clock).
import type {Movie} from './movie-bank.ts';
import {cleanCap,clueLeaks,likeness} from './cap.ts';
import {practicePools,shuffle,type PracticePool} from './practice.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export type Side=0|1;
export type FoRound={id:number;clues:[string,string,string];options:number[]};
/** `clue` is 1 to 3, or 0 when nobody got it. */
export type FoResult={round:FoRound;winner:Side|null;clue:number;points:number;picks:[number|null,number|null]};
export type FoMatch={deck:FoRound[];pos:number;target:number;scores:[number,number];picks:[number|null,number|null];log:FoResult[]};

export const foPoints=[300,200,100] as const;
export const foClueMs=6000;
export const foRoundMs=foClueMs*3;
export const foDeckSize=40;
export const foTargets=[{value:500,label:'Quick',hint:'500'},{value:1000,label:'Classic',hint:'1,000'},{value:2000,label:'Long',hint:'2,000'}] as const;
export const foStorageKey='three-clues-faceoff-v1';
export const foUrl='https://movie-in-three-clues.vercel.app/?faceoff=1';
export const foStage=(elapsed:number)=>Math.max(0,Math.min(2,Math.floor(elapsed/foClueMs)));

/* ---------- The deck ---------- */
/** The four titles already narrow it down, so the letter hint would hand over the answer. */
const tidy=(c:string)=>c.replace(/\s*Title hint:.*$/,'').replace(/\.\.$/,'.').trim();
/** `ids` must be in a stable order. Wrong options are near misses (same language, nearby year) that none of the clues could describe. */
export function buildFaceoffDeck(ids:readonly number[],bank:readonly Movie[],seed:string,size=foDeckSize):FoRound[]{
 const rng=seededRng(`faceoff:${seed}`),seen=new Set<string>(),titles=ids.filter(i=>!seen.has(bank[i].title)&&!!seen.add(bank[i].title));
 const out:FoRound[]=[];
 for(const id of shuffle(titles,rng)){
  if(out.length>=size)break;
  const m=bank[id],clues=m.clues.map(tidy);
  if(clues.length!==3||clues.some(c=>!c)||clues.some(c=>clueLeaks(m,c)))continue;
  const fits=shuffle(titles,rng).filter(o=>o!==id&&clues.every(c=>cleanCap(bank[o],m,c))).slice(0,24);
  if(fits.length<3)continue;
  const wrong=fits.sort((a,b)=>likeness(bank[b],m)-likeness(bank[a],m)).slice(0,3);
  out.push({id,clues:clues as [string,string,string],options:shuffle([id,...wrong],rng)});
 }
 return out;
}

/* ---------- The match ---------- */
export const startFaceoff=(deck:FoRound[],target:number):FoMatch=>({deck,pos:0,target,scores:[0,0],picks:[null,null],log:[]});
/** True once the round on the table has a result. */
export const foSettled=(m:FoMatch)=>m.log.length>m.pos;
export const foOver=(m:FoMatch)=>m.scores.some(s=>s>=m.target)||foSettled(m)&&m.pos>=m.deck.length-1;
export const foWinner=(m:FoMatch):Side|null=>m.scores[0]===m.scores[1]?null:m.scores[0]>m.scores[1]?0:1;
const settle=(m:FoMatch,winner:Side|null,stage:number):FoMatch=>{
 const points=winner===null?0:foPoints[stage]??0,scores:[number,number]=[...m.scores];
 if(winner!==null)scores[winner]+=points;
 return {...m,scores,log:[...m.log,{round:m.deck[m.pos],winner,clue:winner===null?0:stage+1,points,picks:m.picks}]};
};
/** One tap per player per round. Returns the same object when the tap doesn't count. */
export function foPick(m:FoMatch,side:Side,option:number,stage:number):FoMatch{
 const round=m.deck[m.pos];
 if(!round||foSettled(m)||m.picks[side]!==null||!round.options.includes(option))return m;
 const picks:[number|null,number|null]=[...m.picks];picks[side]=option;
 const next={...m,picks};
 if(option===round.id)return settle(next,side,stage);
 return picks[0]!==null&&picks[1]!==null?settle(next,null,stage):next;
}
export const foTimeout=(m:FoMatch)=>foSettled(m)?m:settle(m,null,2);
export const foNext=(m:FoMatch):FoMatch=>!foSettled(m)||foOver(m)?m:{...m,pos:m.pos+1,picks:[null,null]};
/** Where the two colours meet, 0 to 1. Above .5 means side 0 is pushing side 1 back. */
export const foTug=(m:Pick<FoMatch,'scores'|'target'>)=>.5+Math.max(-1,Math.min(1,(m.scores[0]-m.scores[1])/m.target))*.38;

/* ---------- The bot ---------- */
export type BotLevel='chill'|'sharp'|'brutal';
export const botLevels:readonly {value:BotLevel;label:string;right:number;from:number;to:number}[]=[
 {value:'chill',label:'Chill',right:.6,from:8000,to:16500},
 {value:'sharp',label:'Sharp',right:.75,from:5000,to:13000},
 {value:'brutal',label:'Brutal',right:.88,from:2600,to:8500},
];
/** Once you are locked out, the bot doesn't keep you waiting. */
export const botHurryMs=2200;
export function botPlan(round:FoRound,level:BotLevel,seed:string):{at:number;option:number}{
 const b=botLevels.find(l=>l.value===level)??botLevels[1],rng=seededRng(`bot:${seed}:${round.id}`);
 const at=Math.round(b.from+rng()*(b.to-b.from)),wrong=round.options.filter(o=>o!==round.id);
 return {at,option:rng()<b.right?round.id:wrong[Math.floor(rng()*wrong.length)]};
}

/* ---------- Saved setup (this browser only) and sharing ---------- */
export type FoPrefs={names:[string,string];rival:'friend'|BotLevel;pool:PracticePool;target:number};
export const foDefaults:FoPrefs={names:['',''],rival:'friend',pool:'mixed',target:1000};
export const foNameMax=12;
export const cleanName=(v:unknown)=>typeof v==='string'?[...v.replace(/[\u0000-\u001f\u007f]/g,'')].slice(0,foNameMax).join(''):'';
export function parseFoPrefs(raw:string|null|undefined):FoPrefs{
 try{
  const d=JSON.parse(raw||'{}')??{};
  return {names:[cleanName(d.names?.[0]),cleanName(d.names?.[1])],
   rival:d.rival==='friend'||botLevels.some(b=>b.value===d.rival)?d.rival:foDefaults.rival,
   pool:practicePools.some(p=>p.value===d.pool)?d.pool:foDefaults.pool,
   target:foTargets.some(t=>t.value===d.target)?d.target:foDefaults.target};
 }catch{return {...foDefaults};}
}
export const roundsWon=(m:Pick<FoMatch,'log'>,side:Side)=>m.log.filter(r=>r.winner===side).length;
/** Spoiler-free: who took each round, never which title it was. */
export function foShareText(m:FoMatch,names:readonly [string,string]){
 const w=foWinner(m),score=(s:Side)=>`${names[s]} ${m.scores[s]}`;
 return `Three Clues · Face-Off ⚔️\n${score(0)} 🟦 vs 🟪 ${score(1)}\n${m.log.map(r=>r.winner===0?'🟦':r.winner===1?'🟪':'⬛').join('')}\n${w===null?'Dead even. Rematch?':`${names[w]} takes it. Who’s next?`}\n${foUrl}`;
}
export function foCardData(m:FoMatch,names:readonly [string,string]):ShareCardData{
 const w=foWinner(m),side=w??0;
 return {kind:'faceoff',mode:'FACE-OFF',subtitle:w===null?`${names[0]} and ${names[1]} finished level`:`${names[w]} beat ${names[w===0?1:0]}`,score:m.scores[side],scoreLabel:'POINTS',
  cells:m.log.length?m.log.map(r=>r.winner===side?(['c1','c2','c3'] as const)[r.clue-1]:r.winner===null?'skip':'miss'):['miss'],
  stats:[{label:'FINAL SCORE',value:`${m.scores[side]}–${m.scores[side===0?1:0]}`},{label:'ROUNDS WON',value:`${roundsWon(m,side)}/${m.log.length}`}],
  badge:w===null?'DRAW':'WINNER',gridTitle:'ROUND BY ROUND',legend:[['c1','CLUE 1'],['c2','CLUE 2'],['c3','CLUE 3'],['miss','LOST'],['skip','NOBODY']],tagline:w===null?'Settle it.':'Who wants next?'};
}
