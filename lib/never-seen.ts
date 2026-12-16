// Never Seen It: everyone at the table gets the same movie, except one player who has to act like they have seen it.
// Pure rules only (no DOM, no clock). Everything a round needs comes from the seed, so a refresh can deal the next one.
import famous from '../data/famous-credits.json' with {type:'json'};
import {cleanName,fuFaces} from './fuse.ts';
import {activeMovieIds,movies} from './game.ts';
import type {Movie} from './movie-bank.ts';
import {shuffle} from './practice.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export {cleanName};
export const nsStorageKey='three-clues-seen-v1',nsSaveKey='three-clues-seen-table-v1';
export const nsUrl='https://movie-in-three-clues.vercel.app/?seen=1';
export const nsMinPlayers=3,nsMaxPlayers=8;
export const nsFaces=fuFaces;
/** How long a caught faker has to name the movie, and how long each player gets when the clock is on. */
export const nsStealMs=20000,nsTalkMs=20000;

/* ---------- Movies everybody knows ---------- */
export const nsPools=[{value:'hits',label:'Big hits'},{value:'indian',label:'Indian hits'},{value:'tv',label:'TV shows'}] as const;
export type NsPool=typeof nsPools[number]['value'];
const genres=new Map((famous as {title:string;year:number;genre:string}[]).map(f=>[`${f.title}:${f.year}`,f.genre]));
const genreOf=(m:Pick<Movie,'title'|'year'>)=>genres.get(`${m.title}:${m.year}`)??'';
/** The game only works when the table has seen the movie, so films come from the best known list and not the whole bank. */
export function nsIndices(pool:NsPool,only:(i:number)=>boolean=()=>true):number[]{
 const region=pool==='hits'?'hollywood':pool,seen=new Set<string>();
 return activeMovieIds.filter(i=>{const m=movies[i];if(m.region!==region||!only(i)||pool!=='tv'&&!genreOf(m)||seen.has(m.title))return false;seen.add(m.title);return true;});
}
const decadeOf=(m:Pick<Movie,'year'>)=>Math.floor(m.year/10)*10;
const kinds:Record<string,string>={animation:'animated movie','science fiction':'sci-fi movie',drama:'drama',comedy:'comedy',thriller:'thriller',romance:'romance',musical:'musical'};
/** All the faker gets to work with. True of the movie, and never enough to name it. */
export function nsHint(m:Movie):string{
 const language=m.language&&m.language!=='English'?`${m.language} `:'',when=`from the ${decadeOf(m)}s`;
 if(m.region==='tv')return `A ${language}show ${when}`.replace(/^A (?=[AEIOU])/,'An ');
 const genre=genreOf(m).split(/\s*\/\s*/)[0],kind=kinds[genre]??`${genre} movie`;
 return `A ${language}${kind} ${when}`.replace(/^A (?=[AEIOU])/i,'An ');
}

/* ---------- What to say ---------- */
/** One question per lap, and everyone answers the same one. None of them says “movie”, so they fit shows too. */
export const nsPrompts=[
 'Describe it in one word.','Give it a score out of 10, and say why.','Which scene lives in your head rent free?','What colour is it?','What’s the right snack for it?',
 'Who would you watch it with?','Would you survive in it? How long?','Do a sound from it.','Give it a one-star review.','What’s the weather like in it?',
 'Describe the main character in two words.','What would they call the sequel?','Would it work on a first date?','Act out one second of it.','What does it smell like?',
 'What should everyone wear to the screening?','Sum up the ending with one face.','Where were you when you first saw it?','What would your mum say about it?','Which character would you block?',
 'What’s the one thing it needs more of?','Who in this room belongs in it?','Pitch it to a five year old.','What song should play over the credits?','What did you feel at the end? One word.',
 'Name one thing you would steal from the set.',
] as const;

/* ---------- A round ---------- */
/** `none`: everybody has seen it. `all`: nobody has. */
export type NsTwist='none'|'all'|null;
export type NsRound={movie:number;twist:NsTwist;faker:number;fakers:number[];decoys:number[];order:number[];prompts:string[];lineup:number[]};
export type NsGame={seed:string;names:string[];pool:NsPool;rounds:number;laps:number;twists:boolean;round:number;swaps:number;used:number[];scores:number[];log:NsResult[]};
export const nsTwistOdds=.14;

export function startNs(o:{seed:string;names:readonly string[];pool:NsPool;rounds:number;laps:number;twists:boolean}):NsGame{
 return {...o,names:o.names.map((n,i)=>cleanName(n).trim()||`Player ${i+1}`),round:0,swaps:0,used:[],scores:o.names.map(()=>0),log:[]};
}
/** Deals the round. `bank` is the pool with posters; titles that already came up are skipped until the bank runs dry. */
export function dealNs(g:NsGame,bank:readonly number[]):NsRound{
 const rng=seededRng(`seen:${g.seed}:${g.round}:${g.swaps}`),n=g.names.length,fresh=bank.filter(i=>!g.used.includes(i)),from=fresh.length>=8?fresh:bank;
 const movie=from[Math.floor(rng()*from.length)],m=movies[movie];
 const roll=rng(),twist:NsTwist=g.twists&&g.round>0?roll<nsTwistOdds?'none':roll<nsTwistOdds*2?'all':null:null;
 const faker=Math.floor(rng()*n),everyone=g.names.map((_,i)=>i),fakers=twist==='none'?[]:twist==='all'?everyone:[faker];
 // Wrong posters for the last chance: same decade or genre first, so the hint alone never points at one poster.
 const close=(i:number)=>(decadeOf(movies[i])===decadeOf(m)?2:0)+(genreOf(movies[i]).split(/\s*\/\s*/)[0]===genreOf(m).split(/\s*\/\s*/)[0]?1:0)+(movies[i].language===m.language?1:0);
 const others=shuffle(from.filter(i=>i!==movie),rng).sort((a,b)=>close(b)-close(a)).slice(0,5);
 // Everyone's deck of questions runs on through the game, so a question only comes back after all the others.
 const deck=shuffle(nsPrompts,seededRng(`seen-ask:${g.seed}`)),at=g.round*(g.laps+1),first=Math.floor(rng()*n);
 return {movie,twist,faker,fakers,decoys:shuffle(from.filter(i=>i!==movie),rng).slice(0,1),order:everyone.map(i=>(first+i)%n),
  prompts:Array.from({length:g.laps+1},(_,i)=>deck[(at+i)%deck.length]),lineup:shuffle([movie,...others],rng)};
}
/** Somebody really has not seen it: new movie, new faker, same round. Anyone may ask, so asking gives nothing away. */
export const swapNs=(g:NsGame,r:NsRound):NsGame=>({...g,swaps:g.swaps+1,used:[...g.used,r.movie]});

/* ---------- The verdict ---------- */
/** A player, `nobody` when the table says no one is faking, or null when two votes in a row were tied. */
export type NsCall=number|'nobody'|null;
export type NsOutcome='caught'|'stole'|'away'|'legit'|'framed'|'allfake';
export type NsResult={outcome:NsOutcome;faker:number|null;accused:number|null;gains:number[]};
export const nsCaughtPoints=100,nsStolePoints=200,nsAwayPoints=300;
export const canSteal=(r:NsRound,call:NsCall)=>typeof call==='number'&&r.twist===null&&call===r.faker;
export function judgeNs(g:NsGame,r:NsRound,call:NsCall,named=false):NsResult{
 const each=(points:(i:number)=>number)=>g.names.map((_,i)=>points(i)),accused=typeof call==='number'?call:null;
 if(r.twist==='all')return {outcome:'allfake',faker:null,accused,gains:each(()=>nsCaughtPoints)};
 if(r.twist==='none')return accused===null?call==='nobody'?{outcome:'legit',faker:null,accused,gains:each(()=>nsCaughtPoints)}:{outcome:'framed',faker:null,accused,gains:each(()=>0)}
  :{outcome:'framed',faker:null,accused,gains:each(i=>i===accused?nsStolePoints:0)};
 if(accused===r.faker)return named?{outcome:'stole',faker:r.faker,accused,gains:each(i=>i===r.faker?nsStolePoints:0)}:{outcome:'caught',faker:r.faker,accused,gains:each(i=>i===r.faker?0:nsCaughtPoints)};
 return {outcome:'away',faker:r.faker,accused,gains:each(i=>i===r.faker?nsAwayPoints:0)};
}
/** Books the result and moves on. `nsOver` is true once the last round is in. */
export const settleNs=(g:NsGame,r:NsRound,x:NsResult):NsGame=>({...g,round:g.round+1,swaps:0,used:[...g.used,r.movie],scores:g.scores.map((s,i)=>s+x.gains[i]),log:[...g.log,x]});
export const nsOver=(g:Pick<NsGame,'log'|'rounds'>)=>g.log.length>=g.rounds;
export const nsStandings=(g:Pick<NsGame,'scores'>)=>g.scores.map((_,i)=>i).sort((a,b)=>g.scores[b]-g.scores[a]||a-b);
export const nsWinners=(g:Pick<NsGame,'scores'>)=>{const top=Math.max(...g.scores);return nsStandings(g).filter(i=>g.scores[i]===top);};
const list=(names:readonly string[])=>names.length<3?names.join(' and '):`${names.slice(0,-1).join(', ')} and ${names[names.length-1]}`;
export const nsWinnerText=(g:Pick<NsGame,'scores'|'names'>)=>{const w=nsWinners(g);return w.length===g.names.length?'Everyone':list(w.map(i=>g.names[i]));};

export const nsWins=(g:Pick<NsGame,'scores'|'names'>)=>{const n=nsWinners(g).length;return n===1||n===g.names.length?'wins':'win';};

export function nsHeadline(g:Pick<NsGame,'names'>,x:NsResult):{title:string;line:string}{
 const f=x.faker===null?'':g.names[x.faker],a=x.accused===null?'':g.names[x.accused];
 switch(x.outcome){
  case 'caught':return {title:'Caught',line:`${f} had never seen it, and couldn’t name it. ${nsCaughtPoints} to everyone else.`};
  case 'stole':return {title:'Stolen',line:`You caught ${f}, but ${f} worked out the title. ${nsStolePoints} points for nerve.`};
  case 'away':return {title:`${f} got away with it`,line:`${x.accused===null?'Nobody could agree.':`${a} was telling the truth.`} ${nsAwayPoints} points to ${f}.`};
  case 'legit':return {title:'Plot twist',line:`Everybody had seen it, and you trusted each other. ${nsCaughtPoints} each.`};
  case 'framed':return x.accused===null?{title:'Plot twist',line:'Everybody had seen it. No points for suspicion.'}:{title:'Plot twist',line:`Everybody had seen it. ${a} was framed and gets ${nsStolePoints}.`};
  case 'allfake':return {title:'Plot twist',line:`Nobody had seen it. Not one of you. ${nsCaughtPoints} each for the acting.`};
 }
}

export type NsAward={player:number;title:string;line:string};
/** Little prizes. Each needs one clear winner. */
export function nsAwards(g:Pick<NsGame,'names'|'log'>):NsAward[]{
 const out:NsAward[]=[],count=(ok:(x:NsResult,i:number)=>boolean)=>g.names.map((_,i)=>g.log.filter(x=>ok(x,i)).length);
 const give=(v:number[],title:string,line:(n:number)=>string)=>{const m=Math.max(...v);if(m>0&&v.filter(x=>x===m).length===1)out.push({player:v.indexOf(m),title,line:line(m)});};
 const times=(n:number)=>n===1?'once':n===2?'twice':`${n} times`;
 give(count((x,i)=>x.faker===i&&(x.outcome==='away'||x.outcome==='stole')),'Best actor',n=>`Faked it ${times(n)} and got paid`);
 give(count((x,i)=>x.accused===i&&x.faker!==i&&x.outcome!=='allfake'),'Guilty face',n=>`Wrongly accused ${times(n)}`);
 give(count((x,i)=>x.outcome==='caught'&&x.faker===i),'Terrible liar',n=>`Caught ${times(n)}`);
 return out;
}

/* ---------- Saved setup, a table that survives a refresh, sharing ---------- */
export type NsPrefs={names:string[];pool:NsPool;rounds:number;laps:number;hint:boolean;twists:boolean;clock:boolean};
export const nsDefaults:NsPrefs={names:['','','',''],pool:'hits',rounds:5,laps:2,hint:true,twists:true,clock:false};
export const nsRoundChoices=[3,5,8] as const,nsLapChoices=[1,2,3] as const;
const oneOf=(v:unknown,of:readonly number[],or:number)=>of.includes(v as number)?v as number:or;
export function parseNsPrefs(raw:string|null|undefined):NsPrefs{
 try{
  const d=JSON.parse(raw||'{}')??{},names=Array.isArray(d.names)?d.names.slice(0,nsMaxPlayers).map(cleanName):[];
  return {names:names.length>=nsMinPlayers?names:nsDefaults.names,pool:nsPools.find(p=>p.value===d.pool)?.value??'hits',rounds:oneOf(d.rounds,nsRoundChoices,5),laps:oneOf(d.laps,nsLapChoices,2),hint:d.hint!==false,twists:d.twists!==false,clock:d.clock===true};
 }catch{return nsDefaults;}
}
/** Only finished rounds are kept. The one in progress is dealt again with a new movie, since the cards may have been seen. */
export const saveNs=(g:NsGame)=>JSON.stringify({...g,swaps:g.swaps+1});
export function parseNsSave(raw:string|null|undefined):NsGame|null{
 try{
  const d=JSON.parse(raw||'null');if(!d||typeof d.seed!=='string'||!Array.isArray(d.names)||d.names.length<nsMinPlayers||d.names.length>nsMaxPlayers)return null;
  const n=d.names.length,whole=(v:unknown,max:number)=>Number.isInteger(v)&&(v as number)>=0&&(v as number)<=max,player=(v:unknown)=>v===null||whole(v,n-1);
  const outcomes:readonly NsOutcome[]=['caught','stole','away','legit','framed','allfake'];
  if(!d.names.every((x:unknown)=>typeof x==='string'&&x)||!nsPools.some(p=>p.value===d.pool)||!nsRoundChoices.includes(d.rounds)||!nsLapChoices.includes(d.laps)||!whole(d.swaps,999))return null;
  if(!Array.isArray(d.used)||!d.used.every((i:unknown)=>whole(i,movies.length-1))||!Array.isArray(d.log)||d.log.length<1||d.log.length>=d.rounds||d.round!==d.log.length)return null;
  if(!d.log.every((x:NsResult)=>outcomes.includes(x?.outcome)&&player(x.faker)&&player(x.accused)&&Array.isArray(x.gains)&&x.gains.length===n&&x.gains.every(p=>whole(p,nsAwayPoints))))return null;
  const log=d.log as NsResult[],scores=d.names.map((_:unknown,i:number)=>log.reduce((s,x)=>s+x.gains[i],0));
  return {seed:d.seed,names:d.names.map(cleanName),pool:d.pool,rounds:d.rounds,laps:d.laps,twists:d.twists===true,round:d.round,swaps:d.swaps,used:d.used,scores,log};
 }catch{return null;}
}

const lineOf=(g:Pick<NsGame,'names'>,x:NsResult)=>{const f=x.faker===null?'':g.names[x.faker];return x.outcome==='caught'?`🚨 ${f} got caught`:x.outcome==='stole'?`🧠 ${f} got caught and still stole it`:x.outcome==='away'?`🎭 ${f} got away with it`:x.outcome==='legit'?'🍿 Nobody was faking':x.outcome==='framed'?x.accused===null?'🖼️ Nobody was faking, nobody was sure':`🖼️ ${g.names[x.accused]} was framed`:'👻 Nobody had seen it';};
/** Spoiler-free: who lied, never about which movie. */
export function nsShareText(g:NsGame){
 const w=nsWinners(g);
 return `Three Clues · Never Seen It 🥸\n${nsWinnerText(g)} ${nsWins(g)} with ${g.scores[w[0]]}.\n${g.log.map(x=>lineOf(g,x)).join('\n')}\nWho’s faking it at your table? ${nsUrl}`;
}
export function nsCardData(g:NsGame):ShareCardData{
 const w=nsWinners(g),did=(o:NsOutcome)=>g.log.filter(x=>x.outcome===o).length;
 return {kind:'seen',mode:'NEVER SEEN IT',subtitle:w.length===1?`${g.names[w[0]]} wins the table`:w.length===g.names.length?'A dead heat':`${w.length} players share the win`,score:g.scores[w[0]],scoreLabel:'WINNING SCORE',
  cells:g.log.map(x=>x.outcome==='away'?'hi':x.outcome==='stole'?'mid':x.outcome==='caught'?'low':'miss'),
  stats:[{label:'PLAYERS',value:String(g.names.length)},{label:'GOT AWAY',value:String(did('away')+did('stole'))},{label:'CAUGHT',value:String(did('caught'))}],
  gridTitle:'ROUND BY ROUND',legend:[['hi','GOT AWAY'],['mid','STOLE IT'],['low','CAUGHT'],['miss','TWIST']],tagline:'Who’s faking it at your table?'};
}
