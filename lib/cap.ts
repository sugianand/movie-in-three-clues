// Cap or No Cap: a poster, a clue, and one question. Does the clue belong to this title (no cap) or was it
// borrowed from another one (cap)? Pure rules only (no DOM, no clock), so a seed deals the same deck everywhere.
import type {Movie} from './movie-bank.ts';
import {practicePools,shuffle,type PracticePool} from './practice.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

/** `from` is the title the clue was written for; it equals `id` when the clue is real. */
export type CapCard={id:number;clue:string;from:number;real:boolean};
export type CapAnswer={card:CapCard;saidReal:boolean;hit:boolean;gain:number};
export type CapRun={
 pool:PracticePool;seed:string;deck:CapCard[];pos:number;answers:CapAnswer[];
 points:number;streak:number;bestStreak:number;
 timeMs:number; // the clock's total length so far: the start time plus bonuses, minus penalties
};

export const capStartMs=60_000;
export const capMissMs=4_000;
export const capBonusMs=5_000;
/** Every this many right calls in a row adds capBonusMs. */
export const capBonusEvery=5;
export const capDeckMax=120;
export const capStorageKey='three-clues-cap-v1';
export const capUrl='https://movie-in-three-clues.vercel.app/?cap=';

/* ---------- Which clues can go on a card ---------- */
const factClue=/^(Released in \d{4}|This \d{4} )/,hintClue=/Title hint:|^The cast includes /;
const words=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[’']s\b/g,'').match(/[a-z0-9]+/g)??[];
const plain=new Set(['about','after','against','before','being','between','every','other','their','there','these','through','under','where','which','while','whose','would','first','young','years','people','takes','themselves','himself','herself','becomes','becoming','movie','series','story','named','plays','directed','released','featuring','includes','group']);
const contentWords=(s:string)=>words(s).filter(w=>w.length>=5&&!plain.has(w)).map(w=>w.slice(0,6));
/** Capitalised words that do not open a sentence: people, places, brands. */
function names(s:string):string[]{
 const out:string[]=[];
 for(const m of s.matchAll(/\p{Lu}[\p{L}’'-]+/gu)){
  const before=s.slice(0,m.index).replace(/[\s“"(]+$/,''),word=words(m[0])[0]??'';
  if(before&&!/[.!?]$/.test(before)&&word.length>2)out.push(word);
 }
 return out;
}
/** "Aliens" and "Alien" are the same word for our purposes. */
const near=(w:string,set:ReadonlySet<string>)=>{for(const t of set)if(t===w||w.length>=4&&(t.startsWith(w)||w.startsWith(t)))return true;return false;};
const firstName=(s:string)=>words(s)[0]??'';

type Profile={story:string[];facts:string[];names:Set<string>;content:Set<string>;title:Set<string>};
function profile(m:Movie):Profile{
 const title=new Set(words(m.title).filter(w=>w.length>=4)),leaks=(c:string)=>words(c).some(w=>near(w,title));
 const usable=m.clues.filter(c=>!hintClue.test(c)&&!leaks(c)).map(c=>c.replace(/\.\.$/,'.'));
 const all=m.clues.map(c=>c.replace(/Title hint:.*$/,''));
 return {story:usable.filter(c=>!factClue.test(c)),facts:usable.filter(c=>factClue.test(c)),names:new Set(all.flatMap(c=>[...names(c),firstName(c)])),content:new Set([...all,m.title].flatMap(contentWords)),title};
}
const profiles=new WeakMap<Movie,Profile>();
const profileOf=(m:Movie)=>{let p=profiles.get(m);if(!p)profiles.set(m,p=profile(m));return p;};
const cluesOf=(m:Movie)=>{const p=profileOf(m);return p.story.length?p.story:p.facts;};

/** True when a clue gives away a word of its own title. */
export const clueLeaks=(m:Movie,clue:string)=>words(clue).some(w=>near(w,profileOf(m).title));

/** True only when `clue`, written for `from`, clearly is not about `shown`: no shared names, sequels, years or subject. */
export function cleanCap(shown:Movie,from:Movie,clue:string):boolean{
 if(shown===from||shown.title===from.title||shown.region!==from.region)return false;
 const a=profileOf(shown),b=profileOf(from);
 if(factClue.test(clue)&&shown.year===from.year)return false;
 for(const w of b.title)if(near(w,a.title))return false;
 const said=words(clue),named=new Set(names(clue));
 if(said.some(w=>near(w,a.title))||[...named].some(w=>a.names.has(w)))return false;
 return new Set(contentWords(clue).filter(w=>a.content.has(w))).size<2;
}

/** How believable a borrowed clue is: same language, a nearby year and one shared word all help the bluff. */
export function likeness(shown:Movie,from:Movie){
 const a=profileOf(shown).content,gap=Math.abs(shown.year-from.year);
 return (shown.language===from.language?3:0)+(gap<=4?2:gap<=10?1:0)+([...profileOf(from).content].some(w=>a.has(w))?1:0);
}
const capLineup=10;

/* ---------- The deck ---------- */
/** `ids` must be in a stable order. Each title is shown once, about half are cap, and never more than three alike in a row. */
export function buildCapDeck(ids:readonly number[],bank:readonly Movie[],seed:string,size=capDeckMax):CapCard[]{
 const rng=seededRng(`cap:${seed}`),seen=new Set<string>();
 const titles=ids.filter(i=>cluesOf(bank[i]).length>0&&!seen.has(bank[i].title)&&!!seen.add(bank[i].title));
 const out:CapCard[]=[],borrowed=new Set<string>(),pick=<T,>(list:readonly T[])=>list[Math.floor(rng()*list.length)];
 for(const id of shuffle(titles,rng)){
  if(out.length>=size)break;
  const last=out.slice(-3).map(c=>c.real),rut=last.length===3&&last.every(r=>r===last[0]);
  const real=rut?!last[0]:rng()<.5,story=profileOf(bank[id]).story.length>0;
  if(!real){
   // Borrow the same kind of clue, so the style of the sentence never gives the answer away.
   const maybe=shuffle(titles,rng).filter(f=>(profileOf(bank[f]).story.length>0)===story&&cluesOf(bank[f]).some(c=>!borrowed.has(c)&&cleanCap(bank[id],bank[f],c))).slice(0,capLineup);
   const from=maybe.length?maybe.reduce((best,f)=>likeness(bank[id],bank[f])>likeness(bank[id],bank[best])?f:best):undefined;
   if(from!==undefined){
    const clue=pick(cluesOf(bank[from]).filter(c=>!borrowed.has(c)&&cleanCap(bank[id],bank[from],c)));
    borrowed.add(clue);out.push({id,clue,from,real:false});continue;
   }
   if(rut)continue;
  }
  out.push({id,clue:pick(cluesOf(bank[id])),from:id,real:true});
 }
 return out;
}

/* ---------- Scoring ---------- */
export const capMultiplier=(streak:number)=>streak>=10?4:streak>=6?3:streak>=3?2:1;
/** Right calls in a row still needed for the next multiplier, or 0 at the top. */
export const capToNext=(streak:number)=>streak>=10?0:(streak>=6?10:streak>=3?6:3)-streak;
export function startCap(pool:PracticePool,seed:string,deck:CapCard[]):CapRun{
 return {pool,seed,deck,pos:0,answers:[],points:0,streak:0,bestStreak:0,timeMs:capStartMs};
}
export const capTimeDelta=(hit:boolean,streak:number)=>!hit?-capMissMs:streak>0&&streak%capBonusEvery===0?capBonusMs:0;
export function callCard(run:CapRun,saidReal:boolean):CapRun{
 const card=run.deck[run.pos];if(!card)return run;
 const hit=card.real===saidReal,streak=hit?run.streak+1:0,gain=hit?100*capMultiplier(streak):0;
 return {...run,pos:run.pos+1,answers:[...run.answers,{card,saidReal,hit,gain}],points:run.points+gain,streak,bestStreak:Math.max(run.bestStreak,streak),timeMs:run.timeMs+capTimeDelta(hit,streak)};
}
export const capRemaining=(run:Pick<CapRun,'timeMs'>,startedAt:number,now:number)=>Math.max(0,run.timeMs-(now-startedAt));
export const capHits=(run:Pick<CapRun,'answers'>)=>run.answers.filter(a=>a.hit).length;

/** How a swipe ends: a long drag or a quick flick counts, anything else springs back. */
export function swipeCall(dx:number,dy:number,ms:number,width:number):boolean|null{
 const far=Math.min(110,width*.28),flick=Math.abs(dx)>34&&Math.abs(dx)/Math.max(1,ms)>.55;
 return Math.abs(dx)>Math.abs(dy)&&(Math.abs(dx)>=far||flick)?dx>0:null;
}

/* ---------- Saved bests (this browser only), links and sharing ---------- */
export type CapBests=Partial<Record<PracticePool,number>>;
export function parseCapBests(raw:string|null|undefined):CapBests{
 const out:CapBests={};
 try{const d=JSON.parse(raw||'{}');for(const {value} of practicePools){const b=d?.bests?.[value];if(typeof b==='number'&&Number.isFinite(b)&&b>0)out[value]=Math.floor(b);}}catch{}
 return out;
}
export function saveCapBest(bests:CapBests,pool:PracticePool,points:number):{bests:CapBests;isBest:boolean}{
 const isBest=points>(bests[pool]??0);
 return {bests:isBest?{...bests,[pool]:points}:bests,isBest};
}
export const capChallengeUrl=(run:Pick<CapRun,'pool'|'seed'|'points'>)=>`${capUrl}${run.pool}.${run.seed}.${run.points}`;
const maxSquares=30;
/** Spoiler-free: right and wrong calls only, no titles or clues. */
export function capShareText(run:Pick<CapRun,'pool'|'seed'|'points'|'answers'|'bestStreak'>){
 const cut=Math.max(0,run.answers.length-maxSquares),squares=(cut?'…':'')+run.answers.slice(cut).map(a=>a.hit?'🟩':'🟥').join('');
 return `Three Clues · Cap or No Cap 🧢\n${squares}\n${run.points} pts · ${capHits(run)}/${run.answers.length} right · ${run.bestStreak} in a row\nSame deck, your turn: ${capChallengeUrl(run)}`;
}
export function capCardData(run:Pick<CapRun,'pool'|'points'|'answers'|'bestStreak'>,isBest:boolean):ShareCardData{
 return {kind:'cap',mode:'CAP OR NO CAP',subtitle:`60 second run · ${practicePools.find(p=>p.value===run.pool)?.label??''}`,score:run.points,scoreLabel:'POINTS',
  cells:run.answers.length?run.answers.map(a=>a.hit?'placed':'miss'):['miss'],
  stats:[{label:'RIGHT CALLS',value:`${capHits(run)}/${run.answers.length}`},{label:'BEST STREAK',value:String(run.bestStreak)}],
  badge:isBest&&run.points>0?'NEW BEST':undefined,gridTitle:'CALL BY CALL',legend:[['placed','RIGHT CALL'],['miss','GOT FOOLED']],tagline:'Can you spot the cap?'};
}
