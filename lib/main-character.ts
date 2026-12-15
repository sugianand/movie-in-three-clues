// Main Character: one phone on one forehead. Friends get the title and help; the guesser tilts the phone down for
// "got it" and up for "skip". Pure rules only (no DOM, no clock, no sensors).
import type {Movie} from './movie-bank.ts';
import {practicePools,shuffle,type PracticePool} from './practice.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export const mcStorageKey='three-clues-main-v1';
export const mcUrl='https://movie-in-three-clues.vercel.app/?main=1';
export const mcMaxPlayers=8,mcNameMax=14,mcMemory=180;
export const mcSeconds=[45,60,90] as const,mcTurnChoices=[1,2,3] as const;

/* ---------- How friends may help ---------- */
export type McStyle={id:string;name:string;rule:string;quiet?:boolean};
/** `quiet` styles use no words at all, so the off-limits list would be noise. */
export const mcStyles:readonly McStyle[]=[
 {id:'say',name:'Say it',rule:'Describe it. Never say the title.'},
 {id:'act',name:'Act it',rule:'Bodies only. No talking.',quiet:true},
 {id:'one',name:'One word',rule:'One word each, then zip it.'},
 {id:'noise',name:'Noises only',rule:'Sound effects. Zero words.',quiet:true},
 {id:'trailer',name:'Trailer voice',rule:'Big, deep, dramatic narrator.'},
 {id:'hate',name:'One-star review',rule:'Describe it like you hated it.'},
 {id:'toddler',name:'Bedtime story',rule:'Explain it to a four-year-old.'},
 {id:'face',name:'Face card',rule:'Facial expressions only.',quiet:true},
 {id:'whisper',name:'Whisper it',rule:'Describe it, but whisper.'},
];
export const mcModes=[
 {value:'chaos',label:'Chaos',hint:'A new rule on every card: trailer voice, noises only, one-star review.'},
 {value:'say',label:'Say it',hint:'Describe it. The title and the names on the card are off limits.'},
 {value:'act',label:'Act it',hint:'Charades. No talking, no mouthing, no pointing at the poster wall.'},
] as const;
export type McMode=typeof mcModes[number]['value'];
/** The rule for a card. Chaos deals the styles in shuffled laps, so nothing comes up twice in a row. */
export function mcStyleAt(mode:McMode,seed:string,pos:number):McStyle{
 if(mode!=='chaos')return mcStyles.find(s=>s.id===mode)!;
 const n=mcStyles.length,lap=(k:number)=>shuffle(mcStyles,seededRng(`${seed}:style:${k}`));
 const k=Math.floor(pos/n),now=lap(k),at=pos%n;
 if(k>0&&now[0].id===lapEnd(lap,k-1))now.push(now.shift()!);
 return now[at];
}
/** Last style of a lap, after that lap's own first card was moved if it had to be. */
function lapEnd(lap:(k:number)=>McStyle[],k:number):string{
 const l=lap(k);
 if(k>0&&l[0].id===lapEnd(lap,k-1))l.push(l.shift()!);
 return l[l.length-1].id;
}

/* ---------- What the friends see ---------- */
const bare=(clue:string)=>clue.replace(/\s*Title hint:.*$/,'').trim();
const listing=/^(This \d{4} .* (?:film|series|show) includes|Released in \d{4}|The cast includes)/;
/** A plot line for friends who have never seen it. Cast listings are no help, so those fall back to the kind of film. */
export function mcHelp(m:Pick<Movie,'clues'|'year'>):string{
 const plot=m.clues.map(bare).find(c=>c&&!listing.test(c)&&!/ plays | voice\)/.test(c));
 if(plot)return plot;
 const genre=/^This \d{4} (.+?) (film|series|show) includes/.exec(m.clues[0]??'');
 return genre?`A ${m.year} ${genre[1].replace(/\s*\/\s*/g,' and ')} ${genre[2]}.`:`Released in ${m.year}.`;
}
const words=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').match(/[a-z0-9]+/g)??[];
const soft=new Set(['a','an','the','this','that','it','its','his','her','their','he','she','they','in','on','at','as','with','after','when','while','released','hindi','tamil','telugu','english','american','indian','each','every','part','film','season','and','of','to','for','from','one','two','three','jr']);
/** Names a friend would reach for first, pulled from the later clues. Never a word of the title: that is banned anyway. */
export function mcOffLimits(m:Pick<Movie,'title'|'clues'>,max=3):string[]{
 const title=new Set(words(m.title)),help=mcHelp({...m,year:0}),out:string[]=[];
 const used=new Set<string>(words(help));
 for(const clue of [...m.clues].reverse()){
  const text=bare(clue);
  // Runs of capitalised words. "of" may sit inside a run (King of the Pirates) but never ends one.
  for(const hit of text.matchAll(/(?<![\p{L}\d])(?:(?:[A-Z]\.\s?)+)?[A-ZÀ-Þ][\p{L}\d]*(?:[-.][\p{L}\d]+)*(?:\s(?:[A-Z]\.\s?)*[A-ZÀ-Þ][\p{L}\d]*(?:[-.][\p{L}\d]+)*)*/gu)){
   const name=hit[0].replace(/[.\s]+$/,''),start=hit.index===0||/[.!?]\s*$/.test(text.slice(0,hit.index)),parts=words(name);
   // A lone capital at the start of a sentence is only a name when the sentence treats it like one.
   if(start&&!name.includes(' ')&&!/^(?:’s|'s|,| and [A-Z]| plays| meets| the [a-z]+ )/.test(text.slice(hit.index+hit[0].length)))continue;
   if(name.length<3||!parts.length||soft.has(parts[0]!)||parts.some(w=>title.has(w)||used.has(w)))continue;
   parts.forEach(w=>used.add(w));out.push(name);
   if(out.length>=max)return out;
  }
 }
 return out;
}

/* ---------- Deck and turns ---------- */
/** Titles the group has not had lately come first; recent ones only return once the fresh ones run out. */
export function buildMcDeck(ids:readonly number[],bank:readonly Pick<Movie,'title'>[],seed:string,recent:readonly number[]=[]):number[]{
 const seen=new Set(recent),titles=new Set<string>(),rng=seededRng(`main:${seed}`);
 const unique=ids.filter(i=>!titles.has(bank[i].title)&&!!titles.add(bank[i].title));
 return [...shuffle(unique.filter(i=>!seen.has(i)),rng),...shuffle(unique.filter(i=>seen.has(i)),rng)];
}
export type McResult='got'|'skip'|'late';
export type McCall={id:number;style:string;result:McResult;ms:number};
export type McTurn={player:number;calls:McCall[]};
export type McSetup={names:string[];mode:McMode;pool:PracticePool;seconds:number;turnsEach:number};
export type McGame=McSetup&{seed:string;deck:number[];pos:number;turns:McTurn[]};
export const mcName=(names:readonly string[],i:number)=>names[i]?.trim()||`Player ${i+1}`;

export const startMc=(setup:McSetup,seed:string,deck:number[]):McGame=>({...setup,seed,deck,pos:0,turns:[{player:0,calls:[]}]});
export const mcTurnCount=(g:Pick<McSetup,'names'|'turnsEach'>)=>g.names.length*g.turnsEach;
export const mcTurn=(g:McGame)=>g.turns[g.turns.length-1];
export const mcCard=(g:McGame)=>g.deck[g.pos%g.deck.length];
const setCalls=(g:McGame,turn:number,calls:McCall[]):McGame=>({...g,turns:g.turns.map((t,i)=>i===turn?{...t,calls}:t)});
export function mcCall(g:McGame,result:McResult,ms:number):McGame{
 const call:McCall={id:mcCard(g),style:mcStyleAt(g.mode,g.seed,g.pos).id,result,ms:Math.max(0,Math.round(ms))};
 return {...setCalls(g,g.turns.length-1,[...mcTurn(g).calls,call]),pos:g.pos+1};
}
/** Wrong tilt, or a shout right on the buzzer: the group can switch any call on the turn's recap. */
export function mcFlip(g:McGame,index:number):McGame{
 const calls=mcTurn(g).calls;if(!calls[index])return g;
 return setCalls(g,g.turns.length-1,calls.map((c,i)=>i!==index?c:{...c,result:c.result==='got'?(i===calls.length-1?'late':'skip'):'got'}));
}
export const mcOver=(g:McGame)=>g.turns.length>=mcTurnCount(g);
export const mcNextTurn=(g:McGame):McGame=>mcOver(g)?g:{...g,turns:[...g.turns,{player:g.turns.length%g.names.length,calls:[]}]};
export const mcGot=(calls:readonly McCall[])=>calls.filter(c=>c.result==='got').length;

export type McStanding={player:number;name:string;got:number;skipped:number;best:number;rank:number};
/** Most titles wins. Ties share the rank. */
export function mcStandings(g:Pick<McGame,'names'|'turns'>):McStanding[]{
 const rows=g.names.map((_,player)=>{
  const turns=g.turns.filter(t=>t.player===player),calls=turns.flatMap(t=>t.calls);
  return {player,name:mcName(g.names,player),got:mcGot(calls),skipped:calls.filter(c=>c.result==='skip').length,best:Math.max(0,...turns.map(t=>mcGot(t.calls))),rank:0};
 });
 return rows.map(r=>({...r,rank:1+rows.filter(o=>o.got>r.got).length})).sort((a,b)=>a.rank-b.rank||a.player-b.player);
}
export const mcWinners=(g:Pick<McGame,'names'|'turns'>)=>{const s=mcStandings(g);return s[0].got>0?s.filter(r=>r.rank===1):[];};
export function mcFastest(g:Pick<McGame,'names'|'turns'>):{id:number;ms:number;name:string}|null{
 let best:{id:number;ms:number;name:string}|null=null;
 for(const t of g.turns)for(const c of t.calls)if(c.result==='got'&&c.ms>0&&(!best||c.ms<best.ms))best={id:c.id,ms:c.ms,name:mcName(g.names,t.player)};
 return best;
}

/* ---------- Tilt ---------- */
const rad=(d:number)=>d*Math.PI/180;
/**
 * Where "up" points, in the phone's own axes, from a deviceorientation event (Z-X'-Y'' angles).
 * z is 1 with the screen facing the ceiling, 0 on a forehead and -1 facing the floor. Unlike raw beta and gamma it
 * reads the same for portrait, landscape and upside down, and it has no jump at 90 degrees.
 */
export function mcUp(beta:number,gamma:number){
 return {x:-Math.cos(rad(beta))*Math.sin(rad(gamma)),y:Math.sin(rad(beta)),z:Math.cos(rad(beta))*Math.cos(rad(gamma))};
}
export const mcTiltAt=.6,mcRestAt=.34;
export type McTilt={armed:boolean;fire:'got'|'skip'|null};
/** One tilt, one call: after a tilt the phone has to come back upright before it can fire again. */
export function mcTilt(armed:boolean,z:number):McTilt{
 if(!armed)return {armed:Math.abs(z)<mcRestAt,fire:null};
 if(z<=-mcTiltAt)return {armed:false,fire:'got'};
 if(z>=mcTiltAt)return {armed:false,fire:'skip'};
 return {armed:true,fire:null};
}
export type McSpin=0|90|-90;
/** With rotation lock on, the page stays portrait while the phone is sideways. This is the turn that puts the title upright. */
export function mcSpin(up:{x:number;y:number},last:McSpin):McSpin{
 if(up.x>.75)return 90;
 if(up.x<-.75)return -90;
 return Math.abs(up.y)>.75?0:last;
}

/* ---------- Saved setup and recent titles (this browser only) ---------- */
export type McSave=McSetup&{recent:number[]};
export const mcDefaults:McSave={names:['',''],mode:'chaos',pool:'mixed',seconds:60,turnsEach:1,recent:[]};
export const mcCleanName=(v:unknown)=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,' ').slice(0,mcNameMax):'';
export function parseMcSave(raw:string|null|undefined):McSave{
 try{
  const d=JSON.parse(raw||'{}')??{};
  const pick=<T,>(list:readonly T[],v:unknown,or:T)=>list.includes(v as T)?v as T:or;
  return {
   names:Array.isArray(d.names)&&d.names.length?d.names.slice(0,mcMaxPlayers).map(mcCleanName):[...mcDefaults.names],
   mode:pick(mcModes.map(m=>m.value),d.mode,mcDefaults.mode),pool:pick(practicePools.map(p=>p.value),d.pool,mcDefaults.pool),
   seconds:pick(mcSeconds as readonly number[],d.seconds,mcDefaults.seconds),turnsEach:pick(mcTurnChoices as readonly number[],d.turnsEach,mcDefaults.turnsEach),
   recent:Array.isArray(d.recent)?d.recent.filter((n:unknown)=>Number.isInteger(n)&&(n as number)>=0).slice(-mcMemory):[],
  };
 }catch{return {...mcDefaults,names:[...mcDefaults.names]};}
}
export const mcRemember=(recent:readonly number[],ids:readonly number[])=>[...recent.filter(i=>!ids.includes(i)),...new Set(ids)].slice(-mcMemory);

/* ---------- Sharing: names and counts, never a title ---------- */
const squares:Record<McResult,string>={got:'🟩',skip:'🟧',late:'⬛'};
export function mcShareText(g:McGame):string{
 const rows=mcStandings(g).map(r=>`${r.name} ${g.turns.filter(t=>t.player===r.player).flatMap(t=>t.calls).map(c=>squares[c.result]).join('')||'⬛'} ${r.got}`);
 return `Three Clues · Main Character 🎬\n${rows.join('\n')}\nPhone on your forehead: ${mcUrl}`;
}
export function mcCardData(g:McGame):ShareCardData{
 const top=mcStandings(g)[0],won=mcWinners(g),calls=g.turns.filter(t=>t.player===top.player).flatMap(t=>t.calls);
 const solo=g.names.length===1,total=g.turns.reduce((s,t)=>s+mcGot(t.calls),0);
 return {kind:'main',mode:'MAIN CHARACTER',subtitle:`${mcModes.find(m=>m.value===g.mode)!.label} · ${g.seconds} seconds · ${practicePools.find(p=>p.value===g.pool)!.label}`,score:top.got,scoreLabel:top.got===1?'TITLE':'TITLES',
  cells:calls.length?calls.map(c=>c.result==='got'?'placed':c.result==='skip'?'skip':'miss'):['miss'],
  stats:[...(solo?[]:[{label:'MAIN CHARACTER',value:won.length===1?top.name.toUpperCase():won.length?'A TIE':'NOBODY'}]),{label:'BEST TURN',value:String(top.best)},...(solo?[]:[{label:'WHOLE CREW',value:String(total)}])],
  gridTitle:'TILT BY TILT',legend:[['placed','GOT IT'],['skip','SKIPPED'],['miss','OUT OF TIME']],tagline:'Phone on your forehead. Who’s next?'};
}
