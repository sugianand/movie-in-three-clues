// Left on Read: a friend texts you a title in emojis, three texts at most. Pure rules only (no DOM, no clock).
// The whole chat is derived from the plays, so a round can always be redrawn from its state.
import {emojiPlots} from './emoji-plots.ts';
import {matches} from './game.ts';
import type {Movie} from './movie-bank.ts';
import {clueMaxPoints,practicePools,shuffle,type PracticePool} from './practice.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export type LorText=readonly [string,string,string];
export type LorPlay={said:string;hit:boolean}|{said:null}; // null is "huh??": spend a text without a guess
export type LorRound={id:number;texts:LorText;options:number[];helped:boolean;plays:LorPlay[]};
export type LorRun={kind:'run'|'dm';pool:PracticePool;seed:string;rounds:LorRound[];pos:number};

export const lorRunLength=8;
export const lorTexts=3;
export const lorStorageKey='three-clues-read-v1';
export const lorUrl='https://movie-in-three-clues.vercel.app/?read=';

/* ---------- Titles that share a world ---------- */
// Emojis can't always separate these, so a sibling guess is free and siblings are never offered side by side.
const worlds=[/^toy story/,/terminator/,/^harry potter/,/lord of the rings/,/star wars|empire strikes|mandalorian|andor/,/^iron man|avengers|captain america|^thor$|^loki$|wandavision|black panther|guardians of|ant-man/,/spider-man/,/batman|dark knight|^joker$|penguin/,/^dune/,/^frozen/,/^aliens?$/,/^top gun/,/^jurassic/,/hunger games/,/^pushpa/,/^baahubali/,/^stree|bhediya/,/^drishyam/,/^k\.g\.f/,/^dhoom/,/^krrish/,/despicable|minions/,/breaking bad|saul/,/^enthiran|^2\.0/,/^jodhaa|^asoka/,/game of thrones|house of the dragon/,/^the boys|gen v/,/^x-men|deadpool/,/^3 idiots|^nanban/,/^kaithi|^vikram$|^leo$/,/^zindagi|^dil chahta/,/^pathaan$|^war$/];
export const sameWorld=(a:Pick<Movie,'title'>,b:Pick<Movie,'title'>)=>{const x=a.title.toLowerCase(),y=b.title.toLowerCase();return worlds.some(w=>w.test(x)&&w.test(y));};

/* ---------- Dealing ---------- */
export const plotFor=(m:Pick<Movie,'title'>):LorText|undefined=>Object.hasOwn(emojiPlots,m.title)?emojiPlots[m.title]:undefined;
/** Four titles to choose from: the answer and three from the same shelf, nearest in year first. */
export function lorOptions(id:number,ids:readonly number[],bank:readonly Movie[],rng:()=>number):number[]{
 const m=bank[id],seen=new Set([m.title]);
 const shelf=shuffle(ids,rng).filter(i=>bank[i].region===m.region&&!sameWorld(bank[i],m)&&!seen.has(bank[i].title)&&!!seen.add(bank[i].title));
 const near=shelf.sort((a,b)=>Math.abs(bank[a].year-m.year)-Math.abs(bank[b].year-m.year)).slice(0,12),picked:number[]=[];
 for(const i of shuffle(near,rng))if(picked.length<3&&picked.every(p=>!sameWorld(bank[p],bank[i])))picked.push(i);
 return shuffle([id,...picked],rng);
}
/** `ids` must be in a stable order, so a seed always starts the same chat. */
export function startLor(pool:PracticePool,seed:string,ids:readonly number[],bank:readonly Movie[],size=lorRunLength):LorRun{
 const rng=seededRng(`read:${seed}`),seen=new Set<string>();
 const deck=shuffle(ids.filter(i=>!!plotFor(bank[i])&&!seen.has(bank[i].title)&&!!seen.add(bank[i].title)),rng).slice(0,size);
 return {kind:'run',pool,seed,pos:0,rounds:deck.map(id=>({id,texts:plotFor(bank[id])!,options:lorOptions(id,ids,bank,rng),helped:false,plays:[]}))};
}
export function startDm(dm:LorDm,ids:readonly number[],bank:readonly Movie[]):LorRun{
 const seed=titleCode(bank[dm.id]);
 return {kind:'dm',pool:'mixed',seed,pos:0,rounds:[{id:dm.id,texts:dm.texts,options:lorOptions(dm.id,ids,bank,seededRng(seed)),helped:false,plays:[]}]};
}

/* ---------- Rules ---------- */
export const solved=(r:LorRound)=>r.plays.some(p=>p.said!==null&&p.hit);
/** Texts on screen so far, 1 to 3. */
export const textsSeen=(r:LorRound)=>Math.min(lorTexts,1+r.plays.filter(p=>p.said===null||!p.hit).length);
export const roundDone=(r:LorRound)=>solved(r)||r.plays.length>=lorTexts;
/** 300, 200 or 100 by text, and half of that once the four options are out. */
export const lorWorth=(r:LorRound)=>clueMaxPoints[textsSeen(r)-1]*(r.helped?.5:1);
export const roundPoints=(r:LorRound)=>solved(r)?lorWorth(r):0;
export const lorTotal=(run:Pick<LorRun,'rounds'>)=>run.rounds.reduce((s,r)=>s+roundPoints(r),0);
export const lorSolves=(run:Pick<LorRun,'rounds'>)=>run.rounds.filter(solved).length;

export type Verdict={kind:'hit'|'miss'}|{kind:'unknown'|'world'|'repeat'};
/** Only a real, new title from outside the answer's world can cost a text. */
export function judge(round:LorRound,guess:string,bank:readonly Movie[],ids:readonly number[]):Verdict&{title:string}{
 const said=guess.trim();
 if(matches(said,bank[round.id]))return {kind:'hit',title:bank[round.id].title};
 const id=ids.find(i=>bank[i].title===said)??ids.find(i=>matches(said,bank[i]));
 const other=id===undefined?bank.find(m=>matches(said,m)):bank[id];
 if(!other)return {kind:'unknown',title:said};
 if(round.plays.some(p=>p.said===other.title))return {kind:'repeat',title:other.title};
 return {kind:sameWorld(other,bank[round.id])?'world':'miss',title:other.title};
}
const change=(run:LorRun,edit:(r:LorRound)=>LorRound):LorRun=>{
 const r=run.rounds[run.pos];
 return !r||roundDone(r)?run:{...run,rounds:run.rounds.map((x,i)=>i===run.pos?edit(r):x)};
};
export const playLor=(run:LorRun,play:LorPlay)=>change(run,r=>({...r,plays:[...r.plays,play]}));
export const helpLor=(run:LorRun)=>change(run,r=>({...r,helped:true}));
export const nextLor=(run:LorRun):LorRun=>roundDone(run.rounds[run.pos])&&run.pos+1<run.rounds.length?{...run,pos:run.pos+1}:run;

/* ---------- The chat ---------- */
export type LorMessage={from:'them'|'me';kind:'emoji'|'text'|'poster';text:string;n?:number;read?:boolean;loved?:boolean};
const hits=[['HOW. one text??','ok that was scary','you did NOT get that off one text'],['ok you’re good','yesss','knew you’d get it'],['took you long enough','finally omg','we got there']] as const;
const misses=['nope','not even close','be serious','no?? look again','wrong movie night'] as const;
const pick=(list:readonly string[],n:number)=>list[n%list.length];
/** Every bubble of one round, in order. `n` only varies the small talk. */
export function lorThread(r:LorRound,bank:readonly Movie[],n:number):LorMessage[]{
 const out:LorMessage[]=[{from:'them',kind:'emoji',text:r.texts[0],n:1}],tv=bank[r.id].region==='tv';
 r.plays.forEach((p,i)=>{
  const hit=p.said!==null&&p.hit,last=!hit&&i+1>=lorTexts;
  out.push({from:'me',kind:'text',text:p.said??(last?'no clue':'huh??'),loved:hit,read:last});
  if(hit){out.push({from:'them',kind:'text',text:pick(hits[i],n)},{from:'them',kind:'poster',text:bank[r.id].title});return;}
  if(last){out.push({from:'them',kind:'poster',text:bank[r.id].title});return;}
  if(p.said!==null)out.push({from:'them',kind:'text',text:pick(tv?misses.slice(0,4):misses,n+i)});
  out.push({from:'them',kind:'emoji',text:r.texts[i+1],n:i+2});
 });
 return out;
}

/* ---------- Text your own: the whole puzzle travels in the link ---------- */
export const lorMaxEmoji=6;
const oneEmoji=/\p{RI}\p{RI}|[0-9#*]️?⃣|(?:\p{Emoji_Presentation}|\p{Extended_Pictographic})(?:️|\p{EMod})?(?:‍(?:\p{Emoji_Presentation}|\p{Extended_Pictographic})(?:️|\p{EMod})?)*/gu;
/** Emojis only: letters, links and anything else are dropped, so a link can never carry a message. */
export const emojisIn=(s:string):string[]=>(s.match(oneEmoji)??[]).slice(0,lorMaxEmoji);
/** Short, stable and not readable: the link shouldn't spoil itself. */
export function titleCode(m:Pick<Movie,'title'|'year'>){
 let h=2166136261;for(const c of `${m.title}|${m.year}`){h^=c.codePointAt(0)!;h=Math.imul(h,16777619);}
 return (h>>>0).toString(36).padStart(7,'0');
}
export type LorDm={id:number;texts:LorText};
/** Room for six of the longest emojis (a couple with two skin tones packs to 46 characters), with some to spare. */
const dmLink=/^dm\.([a-z0-9]{7})\.([a-z0-9-]{1,400})\.([a-z0-9-]{1,400})\.([a-z0-9-]{1,400})$/;
const pack=(s:string)=>[...s].map(c=>c.codePointAt(0)!.toString(36)).join('-');
export const dmUrl=(dm:LorDm,bank:readonly Movie[])=>`${lorUrl}dm.${titleCode(bank[dm.id])}.${dm.texts.map(pack).join('.')}`;
export function parseDm(value:string|null|undefined,bank:readonly Movie[],ids:readonly number[]):LorDm|null{
 const m=dmLink.exec(value??'');if(!m)return null;
 const id=ids.find(i=>titleCode(bank[i])===m[1]);if(id===undefined)return null;
 const texts=m.slice(2).map(t=>{
  try{const raw=t.split('-').map(c=>String.fromCodePoint(parseInt(c,36))).join(''),list=emojisIn(raw);return list.join('')===raw?raw:'';}catch{return '';}
 });
 return texts.every(Boolean)?{id,texts:texts as unknown as LorText}:null;
}
export const dmShareText=(dm:LorDm,bank:readonly Movie[])=>`${dm.texts[0]}\nGuess the ${bank[dm.id].region==='tv'?'show':'movie'}. I’ve got two more texts if you’re stuck.\n${dmUrl(dm,bank)}`;

/* ---------- Saved bests, links and sharing ---------- */
export type LorBests=Partial<Record<PracticePool,number>>;
export function parseLorBests(raw:string|null|undefined):LorBests{
 const out:LorBests={};
 try{const d=JSON.parse(raw||'{}');for(const {value} of practicePools){const b=d?.bests?.[value];if(typeof b==='number'&&Number.isFinite(b)&&b>0)out[value]=Math.floor(b);}}catch{}
 return out;
}
export function saveLorBest(bests:LorBests,pool:PracticePool,points:number){
 const isBest=points>(bests[pool]??0);return {bests:isBest?{...bests,[pool]:points}:bests,isBest};
}
export const lorGrade=(r:LorRound):'c1'|'c2'|'c3'|'miss'=>solved(r)?(['c1','c2','c3'] as const)[textsSeen(r)-1]:'miss';
const squares={c1:'🟩',c2:'🟨',c3:'🟧',miss:'⬛'} as const;
export const lorChallengeUrl=(run:LorRun)=>`${lorUrl}${run.pool}.${run.seed}.${lorTotal(run)}`;
/** Spoiler-free: how many texts each title took, never the emojis or the titles. */
export const lorShareText=(run:LorRun)=>`Three Clues · Left on Read 💬\n${run.rounds.map(r=>squares[lorGrade(r)]).join('')}\n${lorTotal(run)} pts · ${lorSolves(run)}/${run.rounds.length} solved\nSame chat, your turn: ${lorChallengeUrl(run)}`;
export function lorCardData(run:LorRun,isBest:boolean):ShareCardData{
 const total=lorTotal(run);
 return {kind:'read',mode:'LEFT ON READ',subtitle:`Emoji plots · ${practicePools.find(p=>p.value===run.pool)?.label??''}`,score:total,scoreLabel:'POINTS',cells:run.rounds.map(lorGrade),
  stats:[{label:'SOLVED',value:`${lorSolves(run)}/${run.rounds.length}`},{label:'FIRST TEXT',value:String(run.rounds.filter(r=>lorGrade(r)==='c1').length)}],
  badge:isBest&&total>0?'NEW BEST':undefined,gridTitle:'CHAT BY CHAT',legend:[['c1','1 TEXT'],['c2','2 TEXTS'],['c3','3 TEXTS'],['miss','LEFT ON READ']],tagline:'Can you read the plot?'};
}
