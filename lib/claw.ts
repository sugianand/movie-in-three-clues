// Claw Machine: nine poster capsules in a pit, three clues about one of them, and a claw.
// Pure rules only (no DOM, no clock). A seed always fills the machine with the same capsules and asks for them in the same order.
import type {Movie} from './movie-bank.ts';
import {cleanCap,clueLeaks} from './cap.ts';
import {sameWorld} from './left-on-read.ts';
import {practicePools,shuffle,type PracticePool} from './practice.ts';
import {sameFranchise} from './redstring.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export const cwStorageKey='three-clues-claw-v1';
export const cwUrl='https://movie-in-three-clues.vercel.app/?claw=';
export const cwPit=9,cwCoins=3,cwPerMachine=4,cwPerfect=500;
export const cwPoints=[300,200,100] as const;

/** Every four prizes the cabinet changes. `clue` is how long each clue lasts, in ms. `grip` is how far off centre the claw can hold on (0 to 1). */
export type CwTwist='warm'|'dark'|'butter'|'boat'|'over'|'jackpot';
export type CwMachine={twist:CwTwist;name:string;rule:string;clue:number;grip:number};
export const cwMachines:readonly CwMachine[]=[
 {twist:'warm',name:'Warm-up',rule:'Read the clue. Grab the right capsule.',clue:10000,grip:.64},
 {twist:'dark',name:'Lights out',rule:'The claw has the only lamp.',clue:10000,grip:.64},
 {twist:'butter',name:'Butterfingers',rule:'Dead centre or it slips.',clue:9500,grip:.36},
 {twist:'boat',name:'On a boat',rule:'Everything slides. Time your drop.',clue:9500,grip:.64},
 {twist:'over',name:'Overdrive',rule:'Fast claw, fast clues.',clue:6000,grip:.64},
 {twist:'jackpot',name:'Jackpot',rule:'Every capsule is gold. Double points.',clue:8000,grip:.64},
];
export const cwOrders=cwMachines.length*cwPerMachine;
export const machineOf=(order:number)=>Math.min(cwMachines.length-1,Math.floor(order/cwPerMachine));

/* ---------- Filling the machine ---------- */
/** `refill` drops in once the order is done. `gold` capsules pay double; there is never more than one in the pit. */
export type CwOrder={id:number;clues:string[];refill:number};
export type CwDeal={start:number[];orders:CwOrder[];gold:number[]};
/** The spelled-out title hint goes: with every title on show in the pit it would be the answer. */
export const cwClues=(m:Pick<Movie,'clues'>)=>m.clues.map(c=>c.replace(/\s*Title hint:.*$/,'').replace(/\.\.$/,'.')).filter(Boolean);
/** Can these two share a pit? Only if no clue for one could be read as the other. Films from different regions get the same check. */
export function apart(a:Movie,b:Movie):boolean{
 if(a.title===b.title||sameFranchise(a.title,b.title)||sameWorld(a,b))return false;
 const as=a.region===b.region?a:{...a,region:b.region};
 return cwClues(b).every(c=>cleanCap(as,b,c))&&cwClues(a).every(c=>cleanCap(b,as,c));
}
/** `ids` must be in a stable order. Only the last clue may name a title word, as in a normal match. Every capsule can share the pit with every other, so any of them makes a fair order. */
export function dealClaw(ids:readonly number[],bank:readonly Movie[],seed:string):CwDeal{
 const rng=seededRng(`claw:${seed}`),seen=new Set<string>();
 const deck=shuffle(ids.filter(i=>{const m=bank[i],c=cwClues(m);return c.length>=3&&!c.slice(0,2).some(x=>clueLeaks(m,x))&&!seen.has(m.title)&&!!seen.add(m.title);}),rng);
 const pit:number[]=[],gold=new Set<number>();
 const next=()=>{
  const at=deck.findIndex(i=>pit.every(p=>apart(bank[i],bank[p])));
  if(at<0)return -1;
  const [id]=deck.splice(at,1);pit.push(id);if(rng()<.3&&!pit.some(p=>gold.has(p)))gold.add(id);
  return id;
 };
 while(pit.length<cwPit&&next()>=0);
 const start=[...pit],orders:CwOrder[]=[];
 while(orders.length<cwOrders&&pit.length){
  const [id]=pit.splice(Math.floor(rng()*pit.length),1);
  orders.push({id,clues:cwClues(bank[id]).slice(0,3),refill:next()});
 }
 return {start,orders,gold:[...gold]};
}
/** What is in the pit while order `n` is open. */
export function pitAt(d:CwDeal,n:number):number[]{
 const gone=new Set(d.orders.slice(0,n).map(o=>o.id));
 return [...d.start,...d.orders.slice(0,n).map(o=>o.refill)].filter(i=>i>=0&&!gone.has(i));
}
export const isGold=(d:CwDeal,order:number,id:number)=>cwMachines[machineOf(order)].twist==='jackpot'||d.gold.includes(id);

/* ---------- Scoring ---------- */
/** `clue` is 1 to 3 for a prize, 0 for one that got away. */
export type CwResult={id:number;clue:number;gain:number;wrong:number[]};
export type CwRun={pool:PracticePool;seed:string;still:boolean;deal:CwDeal;order:number;wrong:number[];log:CwResult[];points:number;coins:number;streak:number;bestStreak:number;over:boolean;perfect:number};
export const startClaw=(pool:PracticePool,seed:string,deal:CwDeal,still=false):CwRun=>({pool,seed,still,deal,order:0,wrong:[],log:[],points:0,coins:cwCoins,streak:0,bestStreak:0,over:!deal.orders.length,perfect:0});
export const cwMultiplier=(streak:number)=>streak>=6?3:streak>=3?2:1;
export const cwGain=(clue:number,streak:number,gold:boolean)=>cwPoints[Math.max(0,Math.min(2,clue))]*cwMultiplier(streak)*(gold?2:1);

/** Closes the open order. Four in a row with no coin lost is a perfect machine: 500 points and a coin back. */
function close(r:CwRun,res:CwResult):CwRun{
 const log=[...r.log,res],order=r.order+1,ended=order%cwPerMachine===0;
 const perfect=ended&&log.slice(-cwPerMachine).every(x=>x.clue>0&&!x.wrong.length);
 return {...r,log,order,wrong:[],points:r.points+(perfect?cwPerfect:0),coins:perfect?Math.min(cwCoins,r.coins+1):r.coins,perfect:r.perfect+(perfect?1:0),over:r.coins<=0||order>=r.deal.orders.length};
}
/** The claw brought `id` up. `clue` (0 to 2) is the clue that was showing when it dropped. */
export function grabClaw(r:CwRun,id:number,clue:number):CwRun{
 const o=r.deal.orders[r.order];
 if(r.over||!o||r.wrong.includes(id)||!pitAt(r.deal,r.order).includes(id))return r;
 if(id!==o.id){
  const coins=r.coins-1,wrong=[...r.wrong,id],next={...r,coins,wrong,streak:0};
  return coins>0?next:{...next,over:true,log:[...r.log,{id:o.id,clue:0,gain:0,wrong}]};
 }
 const streak=r.streak+1,gain=cwGain(clue,streak,isGold(r.deal,r.order,id));
 return close({...r,streak,bestStreak:Math.max(r.bestStreak,streak),points:r.points+gain},{id,clue:Math.max(0,Math.min(2,clue))+1,gain,wrong:r.wrong});
}
/** The last clue ran out (or the player passed). It costs a coin and the capsule leaves the pit. */
export function missClaw(r:CwRun):CwRun{
 const o=r.deal.orders[r.order];if(r.over||!o)return r;
 return close({...r,coins:r.coins-1,streak:0},{id:o.id,clue:0,gain:0,wrong:r.wrong});
}
export const cwHits=(r:Pick<CwRun,'log'>)=>r.log.filter(x=>x.clue>0).length;
/** Every order answered with a coin to spare. */
export const cwEmptied=(r:CwRun)=>r.over&&r.coins>0;

/* ---------- Saved bests (this browser only), links and sharing ---------- */
export type CwBests=Partial<Record<PracticePool|`${PracticePool}-still`,number>>;
const bestKey=(pool:PracticePool,still:boolean)=>still?`${pool}-still` as const:pool;
export const cwBest=(b:CwBests,pool:PracticePool,still:boolean)=>b[bestKey(pool,still)]??0;
export function parseCwBests(raw:string|null|undefined):CwBests{
 const out:CwBests={};
 try{const d=JSON.parse(raw||'{}');for(const {value} of practicePools)for(const still of [false,true]){const k=bestKey(value,still),b=d?.bests?.[k];if(typeof b==='number'&&Number.isFinite(b)&&b>0)out[k]=Math.floor(b);}}catch{}
 return out;
}
export function saveCwBest(b:CwBests,r:Pick<CwRun,'pool'|'still'|'points'>):{bests:CwBests;isBest:boolean}{
 const isBest=r.points>cwBest(b,r.pool,r.still);
 return {bests:isBest?{...b,[bestKey(r.pool,r.still)]:r.points}:b,isBest};
}
export const cwChallengeUrl=(r:Pick<CwRun,'pool'|'seed'|'points'|'still'>)=>`${cwUrl}${r.pool}.${r.seed}.${r.points}${r.still?'&still=1':''}`;
const squares=['🟥','🟩','🟨','🟧'];
/** Spoiler-free: which clue each prize took, never a title. */
export function cwShareText(r:CwRun){
 return `Three Clues · Claw Machine 🕹️\n${r.log.map(x=>squares[x.clue]).join('')}\n${r.points} pts · ${cwHits(r)} prizes · ${r.bestStreak} in a row\nSame machine, your turn: ${cwChallengeUrl(r)}`;
}
export function cwCardData(r:CwRun,isBest:boolean):ShareCardData{
 return {kind:'claw',mode:'CLAW MACHINE',subtitle:`${r.still?'No clock · ':''}${practicePools.find(p=>p.value===r.pool)?.label??''}`,score:r.points,scoreLabel:'POINTS',
  cells:r.log.map(x=>x.clue===1?'c1':x.clue===2?'c2':x.clue===3?'c3':'miss'),
  stats:[{label:'PRIZES',value:String(cwHits(r))},{label:'BEST STREAK',value:String(r.bestStreak)},{label:'MACHINE',value:`${machineOf(Math.max(0,r.log.length-1))+1}/${cwMachines.length}`}],
  badge:isBest&&r.points>0?'NEW BEST':undefined,tagline:'Think you’ve got better grip?'};
}
