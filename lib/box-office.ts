// Box Office: a run-based mode. Every title you solve sells tickets: seats times hype. Between nights you sign a
// crew card that bends the maths, and every third night a critic bends it back. Pure rules only (no DOM, no clock).
// A run is its seed plus the list of moves, so a save, a refresh and a challenge link all replay to the same table.
import {buildFaceoffDeck,type FoRound} from './faceoff.ts';
import type {Movie} from './movie-bank.ts';
import {practicePools,shuffle,type PracticePool} from './practice.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export const boNights=6,boTitles=3,boShuffles=2,boOffer=3,boDeckSize=60,boScoreMax=999_999;
export const boSeats=100,boHype=[3,2,1] as const;
export const boStorageKey='three-clues-box-v1';
export const boUrl='https://movie-in-three-clues.vercel.app/?box=';

/* ---------- Critics ---------- */
export const critics=[
 {id:'latecomer',name:'The Latecomer',rule:'Clue 1 is gone. Every title opens on clue 2.'},
 {id:'walkout',name:'The Walkout',rule:'No clue 3. Two guesses, then the room empties.'},
 {id:'skeptic',name:'The Skeptic',rule:'Hype starts at 1, whatever the clue.'},
 {id:'smallroom',name:'The Small Room',rule:'Only 40 seats to start with, not 100.'},
] as const;
export type Critic=typeof critics[number];

/* ---------- Crew cards ---------- */
/** Everything a card may look at when a title sells. `solves` and `streak` already count this one. */
export type Sale={movie:Movie;clue:number;slot:number;nightSolves:number;solves:number;streak:number;afterMiss:boolean;wrong:number;crew:number};
export type Boost={seats?:number;hype?:number;times?:number};
export type CrewCard={id:string;name:string;text:string;tier:'common'|'rare'|'star';
 /** Depends on the hidden title, so it can't be shown before the reveal. */
 secret?:(m:Movie)=>boolean;boost?:(s:Sale)=>Boost|null};
const wordCount=(t:string)=>t.trim().split(/\s+/).length;
const when=(ok:boolean,b:Boost)=>ok?b:null;
const onTitle=(secret:(m:Movie)=>boolean,b:Boost)=>({secret,boost:(s:Sale)=>when(secret(s.movie),b)});
export const crewCards:readonly CrewCard[]=[
 {id:'popcorn',name:'Popcorn Guy',tier:'common',text:'+60 seats on every solve',boost:()=>({seats:60})},
 {id:'hypeman',name:'Hype Man',tier:'common',text:'+2 hype on every solve',boost:()=>({hype:2})},
 {id:'coldopen',name:'Cold Open',tier:'common',text:'Solve on clue 1: +4 hype',boost:s=>when(s.clue===1,{hype:4})},
 {id:'slowburn',name:'Slow Burn',tier:'common',text:'Solve on clue 3: +6 hype',boost:s=>when(s.clue===3,{hype:6})},
 {id:'throwback',name:'Throwback',tier:'common',text:'Released before 2010: +5 hype',...onTitle(m=>m.year<2010,{hype:5})},
 {id:'freshprint',name:'Fresh Print',tier:'common',text:'Released in 2010 or later: +120 seats',...onTitle(m=>m.year>=2010,{seats:120})},
 {id:'oneword',name:'One-Word Wonder',tier:'common',text:'One-word title: +6 hype',...onTitle(m=>wordCount(m.title)===1,{hype:6})},
 {id:'longtitle',name:'Wide Poster',tier:'common',text:'Title of 3 or more words: +180 seats',...onTitle(m=>wordCount(m.title)>=3,{seats:180})},
 {id:'subtitles',name:'Subtitles On',tier:'common',text:'Not in English: +120 seats',...onTitle(m=>m.language!=='English',{seats:120})},
 {id:'merch',name:'Merch Table',tier:'common',text:'+30 seats for every crew card you own',boost:s=>({seats:30*s.crew})},
 {id:'understudy',name:'Understudy',tier:'rare',text:'Your first wrong guess each night doesn’t cost a clue'},
 {id:'screening',name:'Test Screening',tier:'rare',text:'One wrong title is crossed out before you start'},
 {id:'wordofmouth',name:'Word of Mouth',tier:'rare',text:'+2 hype for each solve in a row, up to +12',boost:s=>({hype:2*Math.min(6,s.streak)})},
 {id:'sleeper',name:'Sleeper Hit',tier:'rare',text:'+15 seats for every title solved this run',boost:s=>({seats:15*s.solves})},
 {id:'matinee',name:'Opening Act',tier:'rare',text:'First title of the night: hype ×2',boost:s=>when(s.slot===0,{times:2})},
 {id:'finale',name:'Big Finale',tier:'rare',text:'Last title of the night: hype ×2',boost:s=>when(s.slot===boTitles-1,{times:2})},
 {id:'redemption',name:'Redemption Arc',tier:'rare',text:'First solve after a miss: hype ×4',boost:s=>when(s.afterMiss,{times:4})},
 {id:'messy',name:'Messy Draft',tier:'rare',text:'+4 hype for each wrong guess before you get it',boost:s=>when(s.wrong>0,{hype:4*s.wrong})},
 {id:'fullhouse',name:'Full House',tier:'star',text:'Solve all 3 in a night: hype ×3 on the third',boost:s=>when(s.nightSolves===boTitles,{times:3})},
 {id:'onetake',name:'One Take',tier:'star',text:'Solve on clue 1: hype ×2',boost:s=>when(s.clue===1,{times:2})},
 {id:'director',name:'Director’s Chair',tier:'star',text:'Hype ×1.5 on every solve',boost:()=>({times:1.5})},
 {id:'raincheck',name:'Rain Check',tier:'star',text:'Once a run: miss the target and stay in anyway'},
];
export const crewCard=(id:string)=>crewCards.find(c=>c.id===id)!;

/* ---------- The run ---------- */
export type SaleStep={from:'base'|string;label:string;seats:number;hype:number};
/** `clue` is 1 to 3, or 0 for a miss. `wrong` counts wrong guesses on this title. */
export type BoResult={id:number;night:number;slot:number;clue:number;wrong:number;sold:number;steps:SaleStep[]};
export type BoPhase='draft'|'play'|'sold'|'won'|'over';
export type BoRun={
 pool:PracticePool;seed:string;moves:string[];deck:FoRound[];critics:string[];
 phase:BoPhase;night:number;slot:number;   // night counts from 0
 crew:string[];offer:string[];shuffles:number;cleared:number;tour:boolean;rainUsed:boolean;rainNight:number;
 clue:number;out:number[];wrong:number;freeUsed:boolean;log:BoResult[];
};
/** Tickets to sell each night. After the sixth, the tour keeps raising it. */
export const boTargets=[450,850,1100,2500,4200,7000] as const;
export const boTarget=(night:number)=>night<boNights?boTargets[night]:Math.round(boTargets[boNights-1]*Math.pow(1.6,night-boNights+1)/100)*100;
export const isCriticNight=(night:number)=>night%3===2;
export const criticFor=(r:Pick<BoRun,'critics'>,night:number):Critic|null=>isCriticNight(night)?critics.find(c=>c.id===r.critics[Math.floor(night/3)%r.critics.length])??null:null;
const firstClue=(r:BoRun)=>criticFor(r,r.night)?.id==='latecomer'?1:0;
export const lastClue=(r:BoRun)=>criticFor(r,r.night)?.id==='walkout'?1:2;
export const boRound=(r:BoRun):FoRound|undefined=>r.deck[r.night*boTitles+r.slot];
export const boLast=(r:Pick<BoRun,'log'>)=>r.log[r.log.length-1];
export const nightSold=(r:Pick<BoRun,'log'>,night:number)=>r.log.reduce((s,x)=>s+(x.night===night?x.sold:0),0);
export const boTotal=(r:Pick<BoRun,'log'>)=>Math.min(boScoreMax,r.log.reduce((s,x)=>s+x.sold,0));
export const boSolves=(r:Pick<BoRun,'log'>)=>r.log.filter(x=>x.clue>0).length;
/** Nights that count as cleared, including one saved by a Rain Check. */
export const nightsCleared=(r:BoRun)=>r.cleared;

/** Cards that could never fire, or would always fire, in this deck are not worth a slot. */
function useful(deck:readonly FoRound[],bank:readonly Movie[]){
 return crewCards.filter(c=>{
  if(!c.secret)return true;
  const share=deck.filter(d=>c.secret!(bank[d.id])).length/Math.max(1,deck.length);
  return share>=.15&&share<=.85;
 }).map(c=>c.id);
}
const weights={common:6,rare:4,star:2} as const;
function dealOffer(r:BoRun,bank:readonly Movie[]):string[]{
 const rng=seededRng(`box-offer:${r.seed}:${r.night}:${r.shuffles}`),left=useful(r.deck,bank).filter(id=>!r.crew.includes(id)),out:string[]=[];
 while(out.length<boOffer&&left.length){
  let at=rng()*left.reduce((s,id)=>s+weights[crewCard(id).tier],0),i=0;
  while(i<left.length-1&&(at-=weights[crewCard(left[i]).tier])>=0)i++;
  out.push(...left.splice(i,1));
 }
 return out;
}
/** `ids` must be in a stable order, so a seed always books the same titles, critics and offers. */
export function startBox(pool:PracticePool,seed:string,ids:readonly number[],bank:readonly Movie[]):BoRun{
 const r:BoRun={pool,seed,moves:[],deck:buildFaceoffDeck(ids,bank,`box:${seed}`,boDeckSize),critics:shuffle(critics.map(c=>c.id),seededRng(`box-critics:${seed}`)),
  phase:'draft',night:0,slot:0,crew:[],offer:[],shuffles:boShuffles,cleared:0,tour:false,rainUsed:false,rainNight:-1,clue:0,out:[],wrong:0,freeUsed:false,log:[]};
 return {...r,offer:dealOffer(r,bank)};
}
function openTitle(r:BoRun,slot:number):BoRun{
 const round=r.deck[r.night*boTitles+slot],rng=seededRng(`box-screen:${r.seed}:${round?.id}`);
 const out=r.crew.includes('screening')&&round?[shuffle(round.options.filter(o=>o!==round.id),rng)[0]]:[];
 return {...r,phase:'play',slot,clue:firstClue(r),out,wrong:0,freeUsed:slot===0?false:r.freeUsed};
}

/* ---------- What a title sells ---------- */
const labelOf=(b:Boost)=>b.times?`×${b.times}`:b.seats?`+${b.seats} seats`:`+${b.hype} hype`;
const half=(n:number)=>Math.round(n*10)/10;
function steps(r:BoRun,movie:Movie,clue:number,open:boolean):SaleStep[]{
 const critic=criticFor(r,r.night)?.id,prev=boLast(r);
 let streak=1;for(let i=r.log.length-1;i>=0&&r.log[i].clue>0;i--)streak++;
 const sale:Sale={movie,clue,slot:r.slot,nightSolves:1+r.log.filter(x=>x.night===r.night&&x.clue>0).length,solves:1+boSolves(r),streak,afterMiss:prev?.clue===0,wrong:r.wrong,crew:r.crew.length};
 let seats=critic==='smallroom'?40:boSeats,hype:number=critic==='skeptic'?1:boHype[clue-1];
 const out:SaleStep[]=[{from:'base',label:`Clue ${clue}`,seats,hype}];
 const fired=r.crew.flatMap(id=>{const c=crewCard(id),b=c.secret&&!open?null:c.boost?.(sale);return b?[{id,b}]:[];});
 // Additions first, then multipliers, so the order you signed people in never costs you.
 for(const {id,b} of [...fired.filter(f=>!f.b.times),...fired.filter(f=>f.b.times)]){
  seats+=b.seats??0;hype=half((hype+(b.hype??0))*(b.times??1));out.push({from:id,label:labelOf(b),seats,hype});
 }
 return out;
}
/** What a solve right now is worth, leaving out cards that would give the title away. */
export function boWorth(r:BoRun,bank:readonly Movie[]):SaleStep{const round=boRound(r)!,all=steps(r,bank[round.id],r.clue+1,false);return all[all.length-1];}
export const soldFor=(s:SaleStep)=>Math.round(s.seats*s.hype);

/* ---------- Moves ---------- */
// d0-d2 sign a card, r reshuffle, g0-g3 guess an option, c open the next clue, n carry on, t go on tour, q cash out
export type BoMove=string;
function settle(r:BoRun,bank:readonly Movie[],hit:boolean):BoRun{
 const round=boRound(r)!,sale=hit?steps(r,bank[round.id],r.clue+1,true):[];
 return {...r,phase:'sold',log:[...r.log,{id:round.id,night:r.night,slot:r.slot,clue:hit?r.clue+1:0,wrong:r.wrong,sold:hit?soldFor(sale[sale.length-1]):0,steps:sale}]};
}
function apply(r:BoRun,move:BoMove,bank:readonly Movie[]):BoRun{
 const round=boRound(r),n=Number(move[1]);
 if(r.phase==='draft'){
  if(move==='r'&&r.shuffles>0){const next={...r,shuffles:r.shuffles-1};return {...next,offer:dealOffer(next,bank)};}
  if(move[0]==='d'&&r.offer[n])return openTitle({...r,crew:[...r.crew,r.offer[n]],offer:[]},0);
  // Every card signed: long tours carry on without a draft.
  if(move==='n'&&!r.offer.length)return openTitle(r,0);
 }
 if(r.phase==='play'&&round){
  if(move==='c'&&r.clue<lastClue(r))return {...r,clue:r.clue+1};
  const option=move[0]==='g'?round.options[n]:undefined;
  if(option===undefined||r.out.includes(option))return r;
  if(option===round.id)return settle(r,bank,true);
  const next={...r,out:[...r.out,option],wrong:r.wrong+1};
  if(r.crew.includes('understudy')&&!r.freeUsed)return {...next,freeUsed:true};
  return r.clue>=lastClue(r)?settle(next,bank,false):{...next,clue:r.clue+1};
 }
 if(r.phase==='sold'&&move==='n'){
  if(r.slot<boTitles-1)return openTitle(r,r.slot+1);
  const made=nightSold(r,r.night)>=boTarget(r.night),rain=!made&&r.crew.includes('raincheck')&&!r.rainUsed;
  if(!made&&!rain)return {...r,phase:'over'};
  const done={...r,cleared:r.cleared+1,rainUsed:r.rainUsed||rain,rainNight:rain?r.night:r.rainNight};
  if(r.night===boNights-1&&!r.tour)return {...done,phase:'won'};
  return nextNight(done,bank);
 }
 if(r.phase==='won'&&move==='t')return nextNight({...r,tour:true},bank);
 return r;
}
function nextNight(r:BoRun,bank:readonly Movie[]):BoRun{
 if((r.night+2)*boTitles>r.deck.length)return {...r,phase:'over'}; // sold out every title in the deck
 const next:BoRun={...r,phase:'draft',night:r.night+1,slot:0};
 return {...next,offer:dealOffer(next,bank)};
}
/** One move. Returns the same object when it doesn't count. */
export function boPlay(r:BoRun,move:BoMove,bank:readonly Movie[]):BoRun{
 const next=apply(r,move,bank);return next===r?r:{...next,moves:[...r.moves,move]};
}

/* ---------- Saves (this browser only) ---------- */
export type BoBest={score:number;nights:number};
export type BoLive={pool:PracticePool;seed:string;moves:string[];id:string;target:number};
export type BoSave={bests:Partial<Record<PracticePool,BoBest>>;live:BoLive|null};
const isPool=(p:unknown):p is PracticePool=>practicePools.some(o=>o.value===p);
const whole=(n:unknown,max:number)=>typeof n==='number'&&Number.isFinite(n)&&n>0?Math.min(max,Math.floor(n)):0;
export function parseBoxSave(raw:string|null|undefined):BoSave{
 const out:BoSave={bests:{},live:null};
 try{
  const d=JSON.parse(raw||'{}');
  for(const {value} of practicePools){const b=d?.bests?.[value],score=whole(b?.score,boScoreMax);if(score)out.bests[value]={score,nights:whole(b.nights,99)};}
  const l=d?.live;
  if(l&&isPool(l.pool)&&/^[a-z0-9]{4,12}$/.test(l.seed)&&Array.isArray(l.moves)&&l.moves.length>0&&l.moves.length<900&&l.moves.every((m:unknown)=>typeof m==='string'&&/^([dg][0-3]|[rcnt])$/.test(m)))
   out.live={pool:l.pool,seed:l.seed,moves:l.moves,id:typeof l.id==='string'?l.id.slice(0,40):l.seed,target:whole(l.target,boScoreMax)};
 }catch{}
 return out;
}
export const replayBox=(live:Pick<BoLive,'pool'|'seed'|'moves'>,ids:readonly number[],bank:readonly Movie[])=>live.moves.reduce((r,m)=>boPlay(r,m,bank),startBox(live.pool,live.seed,ids,bank));
export function saveBoxBest(save:BoSave,r:BoRun):{save:BoSave;isBest:boolean}{
 const old=save.bests[r.pool],score=boTotal(r),isBest=score>(old?.score??0);
 return {isBest,save:{...save,bests:score>0?{...save.bests,[r.pool]:{score:Math.max(score,old?.score??0),nights:Math.max(r.cleared,old?.nights??0)}}:save.bests}};
}

/* ---------- Results and sharing: never a title ---------- */
export const nightsPlayed=(r:Pick<BoRun,'log'>)=>r.log.length?boLast(r).night+1:0;
export const topSale=(r:Pick<BoRun,'log'>)=>r.log.reduce((m,x)=>Math.max(m,x.sold),0);
const grade=(x:BoResult)=>x.clue?(['c1','c2','c3'] as const)[x.clue-1]:'miss';
const squares={c1:'🟩',c2:'🟨',c3:'🟧',miss:'⬛'} as const;
export function boHeadline(r:BoRun){
 if(r.cleared>=boNights)return r.tour?`${r.cleared} nights on tour.`:'Sold out. All six nights.';
 return r.cleared===0?'Closed on opening night.':`Closed on night ${r.cleared+1}.`;
}
export const boChallengeUrl=(r:BoRun)=>`${boUrl}${r.pool}.${r.seed}.${boTotal(r)}`;
export function boShareText(r:BoRun){
 const rows=Array.from({length:nightsPlayed(r)},(_,n)=>r.log.filter(x=>x.night===n).map(x=>squares[grade(x)]).join('')).join(' ');
 return `Three Clues · Box Office 🍿\n${boHeadline(r)}\n${rows}\n${boTotal(r).toLocaleString('en-US')} tickets · crew of ${r.crew.length}\nSame run, your crew: ${boChallengeUrl(r)}`;
}
export function boCardData(r:BoRun,isBest:boolean):ShareCardData{
 return {kind:'box',mode:'BOX OFFICE',subtitle:`${boHeadline(r)} ${practicePools.find(p=>p.value===r.pool)?.label??''}`,score:boTotal(r),scoreLabel:'TICKETS SOLD',cells:r.log.length?r.log.map(grade):['miss'],
  stats:[{label:'NIGHTS',value:String(r.cleared)},{label:'BIGGEST SALE',value:topSale(r).toLocaleString('en-US')},{label:'CREW',value:String(r.crew.length)}],
  badge:isBest?'NEW BEST':undefined,gridTitle:'TITLE BY TITLE',tagline:'Build a better crew.'};
}
