// Scratch Off: a poster under foil, four titles, and a value that drops with every bit of foil you take off.
// Pure rules only (no DOM, no clock), so a seed prints the same roll of tickets on every device.
import type {Movie} from './movie-bank.ts';
import {buildFaceoffDeck,type FoRound} from './faceoff.ts';
import {practicePools,type PracticePool} from './practice.ts';
import {liveStreak,rewindDay,rewindNumber} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export const scratchTickets=5;
export const scratchMax=500;
export const scratchFloor=50;
export const scratchClueCost=60;
/** Points lost if you could scratch the whole ticket at the normal rate. The floor kicks in long before that. */
export const scratchRate=1000;
/** The last ticket of a roll pays double. */
export const goldenTicket=scratchTickets-1;
export const scratchStorageKey='three-clues-scratch-v1';
export const scratchUrl='https://movie-in-three-clues.vercel.app/?scratch=';

/* ---------- Foil: a grid of small squares over a 2:3 poster ---------- */
export const foilCols=24,foilRows=36,foilCells=foilCols*foilRows;
/** Most posters print the title low down, so foil from this row to the bottom edge costs more. */
export const titleRow=26;
export const titleCost=3;
/** Coin size, as a share of the ticket's width. */
export const coinRadius=.078;
export type Foil=Uint8Array;
export const newFoil=():Foil=>new Uint8Array(foilCells);
/** Scratches a straight line between two points (x and y run 0 to 1). Changes `foil` and returns how many squares came off. */
export function scratchLine(foil:Foil,x0:number,y0:number,x1:number,y1:number,r=coinRadius):number{
 const ax=x0*foilCols,ay=y0*foilRows,dx=x1*foilCols-ax,dy=y1*foilRows-ay,rad=r*foilCols,len=dx*dx+dy*dy;
 const c0=Math.max(0,Math.floor(Math.min(ax,ax+dx)-rad)),c1=Math.min(foilCols-1,Math.ceil(Math.max(ax,ax+dx)+rad));
 const r0=Math.max(0,Math.floor(Math.min(ay,ay+dy)-rad)),r1=Math.min(foilRows-1,Math.ceil(Math.max(ay,ay+dy)+rad));
 let off=0;
 for(let row=r0;row<=r1;row++)for(let col=c0;col<=c1;col++){
  const i=row*foilCols+col;if(foil[i])continue;
  const px=col+.5-ax,py=row+.5-ay,t=len?Math.max(0,Math.min(1,(px*dx+py*dy)/len)):0;
  if((px-t*dx)**2+(py-t*dy)**2<=rad*rad){foil[i]=1;off++;}
 }
 return off;
}
/** Share of the foil still on the ticket, 0 to 100. */
export function foilLeft(foil:Foil){let off=0;for(const c of foil)off+=c;return Math.round((1-off/foilCells)*100);}
/** What the ticket pays right now: 500 at most, minus the foil and any clues, never under 50, in steps of 5. */
export function ticketValue(foil:Foil,clues:number,golden=false){
 let cost=0;for(let i=0;i<foilCells;i++)if(foil[i])cost+=i>=titleRow*foilCols?titleCost:1;
 const raw=scratchMax-cost/foilCells*scratchRate-clues*scratchClueCost;
 return Math.max(scratchFloor,Math.ceil(raw/5)*5)*(golden?2:1);
}
/** Foil as hex, so a refresh can't put it back on. */
export function packFoil(foil:Foil){
 let out='';for(let i=0;i<foilCells;i+=4)out+=(foil[i]|foil[i+1]<<1|foil[i+2]<<2|foil[i+3]<<3).toString(16);return out;
}
export function unpackFoil(hex:unknown):Foil{
 const foil=newFoil();
 if(typeof hex!=='string'||hex.length!==foilCells/4||!/^[0-9a-f]+$/.test(hex))return foil;
 for(let i=0;i<foilCells;i++)foil[i]=parseInt(hex[i>>2],16)>>(i&3)&1;
 return foil;
}

/* ---------- A roll of tickets ---------- */
export type ScratchKind='daily'|'free';
export type ScratchResult={pick:number;hit:boolean;points:number;left:number;clues:number};
export type ScratchRun={kind:ScratchKind;pool:PracticePool;seed:string;deck:FoRound[];results:ScratchResult[]};
/** `ids` must be in a stable order. Options are Face-Off's: near misses that no clue on the ticket could describe. */
export const buildRoll=(ids:readonly number[],bank:readonly Movie[],seed:string)=>buildFaceoffDeck(ids,bank,`scratch:${seed}`,scratchTickets);
export const startRoll=(kind:ScratchKind,pool:PracticePool,seed:string,deck:FoRound[],results:ScratchResult[]=[]):ScratchRun=>({kind,pool,seed,deck,results:results.slice(0,deck.length)});
/** One call per ticket. A wrong title voids it. Returns the same object when the call doesn't count. */
export function callTicket(run:ScratchRun,pick:number,foil:Foil,clues:number):ScratchRun{
 const at=run.results.length,ticket=run.deck[at];
 if(!ticket||!ticket.options.includes(pick))return run;
 const hit=pick===ticket.id;
 return {...run,results:[...run.results,{pick,hit,points:hit?ticketValue(foil,clues,at===goldenTicket):0,left:foilLeft(foil),clues}]};
}
export const rollTotal=(results:readonly ScratchResult[])=>results.reduce((s,r)=>s+r.points,0);
export const rollHits=(results:readonly ScratchResult[])=>results.filter(r=>r.hit).length;
export const dailyRollSeed=(day:string)=>`daily:${day}`;

/* ---------- Saved progress (this browser only) ---------- */
export type ScratchSave={
 bests:Partial<Record<PracticePool,number>>;
 daily?:{day:string;results:ScratchResult[];foil?:string;clues?:number}; // foil and clues belong to the ticket in hand
 streak:{days:number;last:string};
};
const whole=(v:unknown,max=1e6)=>typeof v==='number'&&Number.isFinite(v)&&v>0?Math.min(max,Math.floor(v)):0;
const isDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v);
export function parseScratchSave(raw:string|null|undefined):ScratchSave{
 const out:ScratchSave={bests:{},streak:{days:0,last:''}};
 try{
  const d=JSON.parse(raw||'{}');if(!d||typeof d!=='object')return out;
  for(const {value} of practicePools){const b=whole(d.bests?.[value]);if(b)out.bests[value]=b;}
  if(isDay(d.daily?.day)&&Array.isArray(d.daily.results)){
   const results=d.daily.results.slice(0,scratchTickets).map((r:Partial<ScratchResult>|null):ScratchResult=>{
    const hit=r?.hit===true;return {pick:whole(r?.pick),hit,points:hit?whole(r?.points,scratchMax*2):0,left:whole(r?.left,100),clues:whole(r?.clues,3)};
   });
   out.daily={day:d.daily.day,results,clues:whole(d.daily.clues,3)};
   if(typeof d.daily.foil==='string')out.daily.foil=d.daily.foil;
  }
  if(isDay(d.streak?.last))out.streak={days:whole(d.streak.days),last:d.streak.last};
 }catch{}
 return out;
}
export function saveDailyRoll(save:ScratchSave,day:string,results:ScratchResult[],foil?:Foil,clues=0):ScratchSave{
 const done=results.length>=scratchTickets&&save.streak.last!==day;
 return {...save,daily:{day,results,foil:foil?packFoil(foil):undefined,clues},streak:done?{days:liveStreak(save.streak,day)+1,last:day}:save.streak};
}
export function saveRollBest(save:ScratchSave,pool:PracticePool,points:number):{save:ScratchSave;isBest:boolean}{
 const isBest=points>(save.bests[pool]??0);
 return {save:isBest?{...save,bests:{...save.bests,[pool]:points}}:save,isBest};
}
// Both dailies turn over at midnight UTC and started on the same day, so they share a number.
export {rewindDay as scratchDay,rewindNumber as scratchNumber};

/* ---------- Links and sharing: foil and points only, never a title or a clue ---------- */
/** Golden tickets are graded on what they paid before doubling. */
export function ticketGrade(r:ScratchResult,at:number):'hi'|'mid'|'low'|'miss'{
 const v=at===goldenTicket?r.points/2:r.points;
 return !r.hit?'miss':v>=400?'hi':v>=250?'mid':'low';
}
export const scratchChallengeUrl=(run:ScratchRun)=>`${scratchUrl}${run.pool}.${run.seed}.${rollTotal(run.results)}`;
const squares={hi:'🟩',mid:'🟨',low:'🟧',miss:'⬛'} as const;
export function scratchShareText(run:ScratchRun,day:string){
 const line=run.results.map((r,i)=>squares[ticketGrade(r,i)]).join(''),total=rollTotal(run.results),kept=foilKept(run.results);
 return run.kind==='daily'
  ?`Three Clues · Daily Scratch #${rewindNumber(day)} 🪙\n${line} ${total} pts\n${kept}% of the foil left\n${scratchUrl}1`
  :`Three Clues · Scratch Off 🪙\n${line} ${total} pts\n${kept}% of the foil left\nSame tickets, your turn: ${scratchChallengeUrl(run)}`;
}
/** Average foil left across the roll. */
export const foilKept=(results:readonly ScratchResult[])=>results.length?Math.round(results.reduce((s,r)=>s+r.left,0)/results.length):0;
export function scratchCardData(run:ScratchRun,day:string,isBest:boolean):ShareCardData{
 const n=run.results.length;
 return {kind:'scratch',mode:run.kind==='daily'?'DAILY SCRATCH':'SCRATCH OFF',subtitle:run.kind==='daily'?`Roll #${rewindNumber(day)} · ${day}`:`Free roll · ${practicePools.find(p=>p.value===run.pool)?.label??''}`,
  score:rollTotal(run.results),scoreLabel:'POINTS',cells:n?run.results.map((r,i)=>ticketGrade(r,i)):['miss'],
  stats:[{label:'WINNERS',value:`${rollHits(run.results)}/${n}`},{label:'FOIL LEFT',value:`${foilKept(run.results)}%`}],
  badge:isBest&&rollTotal(run.results)>0?'NEW BEST':undefined,gridTitle:'TICKET BY TICKET',legend:[['hi','400 AND UP'],['mid','250 AND UP'],['low','UNDER 250'],['miss','VOID']],tagline:'Scratch less, win more.'};
}
