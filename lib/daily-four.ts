// Daily Four: the four daily puzzles on one strip of tickets, graded out of three stars each. Pure rules only
// (no DOM, no clock). The games keep their own saves; this record only remembers how today went.
import {liveStreak,parseRewindSave,placedCount,rewindDailyCards,rewindNumber} from './rewind.ts';
import {parseScratchSave,rollTotal,scratchTickets} from './scratch.ts';
import {parseRsSave} from './redstring-save.ts';
import type {ShareCardData} from './share-card.ts';

export type DfGame='premiere'|'string'|'scratch'|'reel';
/** `n` is the game's own result: points, or posters placed for the reel. `cuts` are the results worth 1, 2 and 3 stars. */
export const dfGames:readonly {id:DfGame;name:string;blurb:string;href:string;mark:string;cuts:readonly [number,number,number]}[]=[
 {id:'premiere',name:'Premiere',blurb:'One movie, three clues',href:'?daily=1',mark:'🎬',cuts:[100,200,300]},
 {id:'string',name:'String',blurb:'16 posters, 4 secret links',href:'?string=1',mark:'📌',cuts:[200,700,900]},
 {id:'scratch',name:'Scratch',blurb:'Five tickets under foil',href:'?scratch=1',mark:'🪙',cuts:[300,1000,1800]},
 {id:'reel',name:'Reel',blurb:'Ten posters, oldest first',href:'?rewind=1',mark:'⏪',cuts:[3,6,9]},
];
export const dfStarsEach=3,dfMaxStars=dfGames.length*dfStarsEach;
export const dfStorageKey='three-clues-daily-four-v1';
export const dfUrl='https://movie-in-three-clues.vercel.app/';

const gameOf=(id:DfGame)=>dfGames.find(g=>g.id===id)!;
export const dfStars=(id:DfGame,n:number)=>gameOf(id).cuts.filter(c=>n>=c).length;
/** The result in the game's own terms. Never a title. */
export const dfLine=(id:DfGame,n:number)=>id==='reel'?`${n}/${rewindDailyCards}`:n.toLocaleString('en-US');

/* ---------- Today's record (this browser only) ---------- */
export type DfResults=Partial<Record<DfGame,number>>;
export type DfSave={
 day:string;results:DfResults;
 stage:number;       // clues already used on an unfinished Premiere, which lives on the server
 seen:DfGame[];      // tickets whose stamp has already landed on the home screen
 streak:{days:number;last:string};
};
const isDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v);
const whole=(v:unknown,max=1e5)=>typeof v==='number'&&Number.isFinite(v)&&v>0?Math.min(max,Math.floor(v)):0;
export function parseDfSave(raw:string|null|undefined):DfSave{
 const out:DfSave={day:'',results:{},stage:0,seen:[],streak:{days:0,last:''}};
 try{
  const d=JSON.parse(raw||'{}');if(!d||typeof d!=='object')return out;
  if(isDay(d.streak?.last))out.streak={days:whole(d.streak.days),last:d.streak.last};
  if(!isDay(d.day))return out;
  out.day=d.day;out.stage=whole(d.stage,2);
  for(const {id} of dfGames)if(typeof d.results?.[id]==='number')out.results[id]=whole(d.results[id]);
  if(Array.isArray(d.seen))out.seen=dfGames.map(g=>g.id).filter(id=>d.seen.includes(id));
 }catch{}
 return out;
}
/** The record for `day`: the saved one, or a clean strip when the saved one is from another day. */
export const dfFor=(save:DfSave,day:string):DfSave=>save.day===day?save:{...save,day,results:{},stage:0,seen:[]};

export type DfRaw={reel?:string|null;scratch?:string|null;string?:string|null};
/** Adds dailies finished before this record existed, and says which ones are half played. */
export function dfToday(save:DfSave,raw:DfRaw,day:string):{save:DfSave;open:DfGame[]}{
 const now=dfFor(save,day),results={...now.results},open:DfGame[]=[];
 const reel=parseRewindSave(raw.reel).daily,scratch=parseScratchSave(raw.scratch).daily,string=parseRsSave(raw.string).daily;
 if(reel?.day===day&&results.reel===undefined){if(reel.marks.length>=rewindDailyCards)results.reel=placedCount(reel.marks);else if(reel.marks.length)open.push('reel');}
 if(scratch?.day===day&&results.scratch===undefined){if(scratch.results.length>=scratchTickets)results.scratch=rollTotal(scratch.results);else open.push('scratch');}
 if(string?.day===day&&results.string===undefined&&(string.tries.length||string.clues.length))open.push('string');
 if(results.premiere===undefined&&now.stage>0)open.push('premiere');
 return {save:{...now,results},open};
}
export const dfCount=(r:DfResults)=>dfGames.filter(g=>r[g.id]!==undefined).length;
export const dfTotal=(r:DfResults)=>dfGames.reduce((s,g)=>s+(r[g.id]===undefined?0:dfStars(g.id,r[g.id]!)),0);
export const dfSwept=(r:DfResults)=>dfCount(r)===dfGames.length;
/** The next ticket to play: a half-played one first, then the first untouched one. */
export const dfNext=(r:DfResults,open:readonly DfGame[]=[])=>dfGames.find(g=>open.includes(g.id)&&r[g.id]===undefined)??dfGames.find(g=>r[g.id]===undefined)??null;

/** Files one finished daily. The first result of the day stands, and an older day never replaces a newer one. */
export function recordDf(save:DfSave,raw:DfRaw,day:string,game:DfGame,n:number):{save:DfSave;changed:boolean;swept:boolean}{
 if(!isDay(day)||save.day>day)return {save,changed:false,swept:false};
 const now=dfToday(save,raw,day).save;
 const results=save.day===day&&save.results[game]!==undefined?now.results:{...now.results,[game]:whole(n)};
 const swept=dfSwept(results)&&now.streak.last!==day;
 const changed=swept||save.day!==day||save.results[game]===undefined;
 return {save:{...now,results,streak:swept?{days:liveStreak(now.streak,day)+1,last:day}:now.streak},changed,swept};
}

/* ---------- Sharing: stars only ---------- */
export function dfShareText(results:DfResults,day:string,streak=0){
 const rows=dfGames.map(g=>{const s=dfStars(g.id,results[g.id]??0);return `${g.mark} ${'⭐'.repeat(s)}${'▫️'.repeat(dfStarsEach-s)}`;});
 return `Three Clues · Daily Four #${rewindNumber(day)}\n${rows.join('\n')}\n${dfTotal(results)}/${dfMaxStars} stars${streak>1?` · ${streak} day sweep streak`:''}\n${dfUrl}`;
}
export function dfCardData(results:DfResults,day:string,streak:number):ShareCardData{
 const stars=dfTotal(results);
 return {kind:'four',mode:'DAILY FOUR',subtitle:`Clean sweep #${rewindNumber(day)} · ${day}`,score:stars,scoreLabel:`OF ${dfMaxStars} STARS`,
  cells:dfGames.map(g=>(['miss','low','mid','hi'] as const)[dfStars(g.id,results[g.id]??0)]),
  stats:[{label:'PUZZLES',value:`${dfCount(results)}/${dfGames.length}`},{label:'SWEEP STREAK',value:`${streak} ${streak===1?'DAY':'DAYS'}`}],
  badge:stars===dfMaxStars?'PERFECT TWELVE':undefined,gridTitle:dfGames.map(g=>g.name.toUpperCase()).join(' · '),
  legend:[['hi','3 STARS'],['mid','2 STARS'],['low','1 STAR'],['miss','NONE']],tagline:'Four puzzles a day. Sweep them.'};
}
