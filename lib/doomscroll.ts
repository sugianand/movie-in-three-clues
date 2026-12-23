// Doomscroll: an endless feed of tiny movie puzzles. Your phone battery is the only life you have, and right answers charge it.
// Pure rules only (no DOM, no clock): a seed deals the same feed on every device, and the caller says how long a post took.
import type {Movie} from './movie-bank.ts';
import {buildCapDeck,cleanCap,clueLeaks} from './cap.ts';
import {plotFor,sameWorld} from './left-on-read.ts';
import {practicePools,shuffle,type PracticePool} from './pools.ts';
import {peopleOf,rsBank,sameFranchise,type RsTitle} from './redstring.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export const dsStorageKey='three-clues-scroll-v1';
export const dsUrl='https://movie-in-three-clues.vercel.app/?scroll=';
/** The feed does end, but you have to be very good to find out. Without a battery clock it is a fixed 30 posts. */
export const dsFeed=150,dsCalmFeed=30;
export const dsCharge=12,dsBigCharge=30,dsMiss=12,dsCalmMiss=20,dsSkip=8;
export const dsChargerEvery=10;

export type DsKind='zoom'|'first'|'emoji'|'cast'|'cap'|'clue'|'glitch'|'link';
export const dsChannels:Record<DsKind,string>={zoom:'Too close',first:'Came out first',emoji:'Emoji plot',cast:'Spot the star',cap:'Cap check',clue:'One clue',glitch:'Bad signal',link:'The link'};
/** `id` is set when the option is a title in the bank. */
export type DsOption={label:string;id?:number};
export type DsPost={
 kind:DsKind;ask:string;text?:string;
 posters:number[];      // pictures that belong to the question (the options can be posters too)
 options:DsOption[];answer:number;
 look:[number,number];  // where a close-up points, 0 to 100
 strips:number[];       // the order a glitched poster's strips are shown in
 charger:boolean;
 fact:string;           // shown once the post is answered
};
export const dsStrips=7;
/** These show posters as the buttons. */
export const pictureOptions=(p:Pick<DsPost,'kind'>)=>p.kind==='first'||p.kind==='cast'||p.kind==='clue';

/* ---------- Building the feed ---------- */
const credits=new Map(rsBank.map(t=>[`${t.title}|${t.year}`,t]));
const creditsOf=(m:Pick<Movie,'title'|'year'>):RsTitle|undefined=>credits.get(`${m.title}|${m.year}`);
/** Two titles that nobody could mix up by accident: different names, different series. */
const apart=(a:Movie,b:Movie)=>a.title!==b.title&&!sameWorld(a,b)&&!sameFranchise(a.title,b.title);
export const dsClueMax=130;
const opening:readonly DsKind[]=['zoom','first','emoji'];
const cluesFor=(m:Movie)=>m.clues.filter(c=>!/Title hint:/.test(c)).map(c=>c.replace(/\.\.$/,'.')).filter(c=>c.length<=dsClueMax&&!clueLeaks(m,c));

/** `well` is the curated pool and `all` adds every other title with known credits. Both must have posters and a stable order. */
export function buildFeed(well:readonly number[],all:readonly number[],bank:readonly Movie[],seed:string,size=dsFeed):DsPost[]{
 const rng=seededRng(`scroll:${seed}`),once=(ids:readonly number[])=>{const seen=new Set<string>();return ids.filter(i=>!seen.has(bank[i].title)&&!!seen.add(bank[i].title));};
 const pool=once(well),wide=once(all).filter(i=>!!creditsOf(bank[i])),tv=bank[pool[0]]?.region==='tv';
 const one=<T,>(list:readonly T[])=>list[Math.floor(rng()*list.length)];
 const recent:number[]=[],seen=(...ids:number[])=>{recent.push(...ids);if(recent.length>44)recent.splice(0,recent.length-44);};
 const fresh=(ids:readonly number[])=>{const s=shuffle(ids,rng),r=new Set(recent);return [...s.filter(i=>!r.has(i)),...s.filter(i=>r.has(i))];};
 // Every title gets its turn as the answer before any comes round again.
 const queue:number[]=[];
 const subject=(ok:(i:number)=>boolean=()=>true)=>{
  for(let pass=0;pass<2;pass++){
   const at=queue.findIndex(i=>ok(i)&&!recent.includes(i));
   if(at>=0)return queue.splice(at,1)[0];
   queue.push(...shuffle(pool.filter(i=>!queue.includes(i)),rng));
  }
  return one(pool.filter(ok));
 };
 /** Believable wrong titles: same side of the bank, and the nearest years and same language first. */
 const others=(id:number,n:number,ok:(i:number)=>boolean=()=>true)=>{
  const m=bank[id],near=fresh(pool.filter(i=>i!==id&&bank[i].region===m.region&&apart(bank[i],m)&&ok(i))).map((i,k)=>({i,w:k*.12+Math.abs(bank[i].year-m.year)+(bank[i].language===m.language?0:14)})).sort((a,b)=>a.w-b.w).slice(0,14).map(x=>x.i),out:number[]=[];
  for(const i of shuffle(near,rng))if(out.length<n&&out.every(o=>apart(bank[o],bank[i])))out.push(i);
  return out;
 };
 const stars=new Map<string,number[]>(),linked=new Map<string,number[]>();
 for(const i of wide){const t=creditsOf(bank[i])!;for(const n of new Set(t.cast))(stars.get(n)??stars.set(n,[]).get(n)!).push(i);for(const n of peopleOf(t))(linked.get(n)??linked.set(n,[]).get(n)!).push(i);}
 const famous=[...stars].filter(([,ids])=>ids.length>=(bank[ids[0]].region==='indian'?4:6)),calledStars:string[]=[];
 const star=()=>{
  const sides=[...new Set(famous.map(([,ids])=>bank[ids[0]].region))],side=one(sides),mine=famous.filter(([,ids])=>bank[ids[0]].region===side),s=one(mine.filter(([n])=>!calledStars.includes(n)));
  if(s){calledStars.push(s[0]);if(calledStars.length>Math.min(12,mine.length/2))calledStars.shift();}
  return s;
 };
 const caps=buildCapDeck(pool,bank,`scroll:${seed}`,60).filter(c=>c.clue.length<=dsClueMax);
 const base=(kind:DsKind,ask:string,o:Partial<DsPost>&Pick<DsPost,'options'|'answer'|'fact'>):DsPost=>({kind,ask,posters:[],look:[50,30],strips:[],charger:false,...o});
 const titled=(ids:number[],id:number)=>{const mix=shuffle(ids,rng);return {options:mix.map(i=>({id:i,label:bank[i].title})),answer:mix.indexOf(id)};};
 const line=(i:number)=>`${bank[i].title}, ${bank[i].year}`,thing=tv?'show':'movie';

 const make:Record<DsKind,()=>DsPost|null>={
  zoom(){const id=subject(),wrong=others(id,3);if(wrong.length<3)return null;seen(id,...wrong);return base('zoom',`Which ${thing} is this?`,{posters:[id],...titled([id,...wrong],id),look:[25+Math.round(rng()*50),12+Math.round(rng()*34)],fact:line(id)});},
  glitch(){
   const id=subject(),wrong=others(id,3);if(wrong.length<3)return null;seen(id,...wrong);
   // Keep shuffling until hardly any strip sits where it belongs.
   let strips=shuffle(Array.from({length:dsStrips},(_,i)=>i),rng);
   for(let k=0;k<20&&strips.filter((s,i)=>s===i).length>1;k++)strips=shuffle(strips,rng);
   return base('glitch',`Fix the signal. Which ${thing}?`,{posters:[id],...titled([id,...wrong],id),strips,fact:line(id)});
  },
  first(){
   const a=subject(),m=bank[a],b=fresh(pool.filter(i=>{const gap=Math.abs(bank[i].year-m.year);return gap>=3&&gap<=14&&bank[i].region===m.region&&apart(bank[i],m);}))[0];
   if(b===undefined)return null;seen(a,b);
   const id=m.year<bank[b].year?a:b;
   return base('first',tv?'Which started first?':'Which came out first?',{...titled([a,b],id),fact:`${bank[id].title}, by ${Math.abs(m.year-bank[b].year)} years`});
  },
  emoji(){
   const id=subject(i=>!!plotFor(bank[i]));if(id===undefined)return null;
   const wrong=others(id,3);if(wrong.length<3)return null;seen(id,...wrong);
   return base('emoji',`Name the ${thing}`,{text:plotFor(bank[id])![rng()<.45?1:2],...titled([id,...wrong],id),fact:line(id)});
  },
  cast(){
   const s=star();if(!s)return null;
   const [name,ids]=s,id=fresh(ids)[0],m=bank[id],own=linked.get(name)??[];
   const wrong:number[]=[];
   for(const i of fresh(wide.filter(i=>bank[i].region===m.region&&Math.abs(bank[i].year-m.year)<=12&&!own.includes(i)))){
    if(wrong.length>=3)break;
    if(wrong.every(w=>apart(bank[w],bank[i]))&&!own.some(o=>sameFranchise(bank[o].title,bank[i].title)))wrong.push(i);
   }
   if(wrong.length<3)return null;seen(id,...wrong);
   return base('cast',`Tap the one starring ${name}`,{...titled([id,...wrong],id),fact:`${name} is in ${bank[id].title}`});
  },
  link(){
   const s=star();if(!s)return null;
   const [name,ids]=s,shown:number[]=[];
   for(const i of fresh(ids))if(shown.length<3&&shown.every(o=>apart(bank[o],bank[i])))shown.push(i);
   if(shown.length<3)return null;
   // A wrong name never worked on any of the three, or on anything from the same series.
   const region=bank[shown[0]].region,clear=(n:string)=>!(linked.get(n)??[]).some(i=>shown.some(o=>!apart(bank[i],bank[o])));
   const wrong:string[]=[];
   for(const [n] of shuffle(famous.filter(([n,f])=>n!==name&&bank[f[0]].region===region),rng)){if(wrong.length>=2)break;if(clear(n))wrong.push(n);}
   if(wrong.length<2)return null;seen(...shown);
   const names=shuffle([name,...wrong],rng);
   return base('link','Who is in all three?',{posters:shown,options:names.map(label=>({label})),answer:names.indexOf(name),fact:`${name}, three times`});
  },
  cap(){
   const c=caps.shift();if(!c)return null;seen(c.id);
   return base('cap',`Is this about ${bank[c.id].title}?`,{text:c.clue,posters:[c.id],options:[{label:'No cap'},{label:'Cap'}],answer:c.real?0:1,fact:c.real?'No cap. That clue is real':`Cap. That is ${bank[c.from].title}`});
  },
  clue(){
   const id=subject(i=>cluesFor(bank[i]).length>0),m=bank[id],clues=m?cluesFor(m):[];if(!clues.length)return null;
   const text=one(clues),wrong=others(id,3,i=>cleanCap(bank[i],m,text));if(wrong.length<3)return null;seen(id,...wrong);
   return base('clue','Which one is this about?',{text,...titled([id,...wrong],id),fact:line(id)});
  },
 };
 const kinds=(Object.keys(make) as DsKind[]).filter(k=>famous.length>=6||k!=='cast'&&k!=='link'),out:DsPost[]=[];
 let bag:DsKind[]=[...opening],stuck=0;
 while(out.length<size&&stuck<200){
  if(!bag.length){bag=shuffle(kinds,rng);if(bag[0]===out[out.length-1]?.kind)bag.push(bag.shift()!);}
  // A kind that could not be dealt can leave the previous one next in line: never post the same kind twice running.
  const next=bag.findIndex(k=>k!==out[out.length-1]?.kind);
  if(next<0){bag=[];continue;}
  const [kind]=bag.splice(next,1),post=make[kind]();
  if(!post){stuck++;continue;}
  stuck=0;out.push({...post,charger:(out.length+1)%dsChargerEvery===0});
 }
 return out;
}

/* ---------- The run ---------- */
export type DsMark='hit'|'miss'|'skip';
export type DsLog={mark:DsMark;likes:number;pick:number};
export type DsRun={pool:PracticePool;seed:string;calm:boolean;posts:DsPost[];pos:number;battery:number;likes:number;streak:number;bestStreak:number;log:DsLog[];over:boolean};
export function startScroll(pool:PracticePool,seed:string,posts:DsPost[],calm=false):DsRun{
 return {pool,seed,calm,posts:calm?posts.slice(0,dsCalmFeed):posts,pos:0,battery:100,likes:0,streak:0,bestStreak:0,log:[],over:false};
}
/** Percent a second. It starts slow and every post makes the phone a bit hotter. */
export const dsDrain=(pos:number)=>4+pos*.1;
/** Time to take a post in before it costs anything. Posts with a sentence to read get longer. */
export const dsGrace=(p:Pick<DsPost,'kind'>)=>p.kind==='clue'||p.kind==='cap'?2600:p.kind==='cast'||p.kind==='link'?1800:1200;
/** What the battery reads `ms` into the post on screen. */
export function batteryAt(r:DsRun,ms:number):number{
 const p=r.posts[r.pos];
 if(!p||r.calm||r.over||r.log.length>r.pos)return r.battery;
 return Math.max(0,r.battery-Math.max(0,ms-dsGrace(p))/1000*dsDrain(r.pos));
}
export const dsMultiplier=(streak:number)=>streak>=20?5:streak>=10?3:streak>=5?2:1;
export const dsHeat=(streak:number)=>streak>=20?'Viral':streak>=10?'Trending':streak>=5?'Blowing up':'In a row';
/** 100 likes, plus up to 100 for a fast answer, times the streak. Without the clock there is no speed bonus. */
export function dsLikes(p:Pick<DsPost,'kind'>,ms:number,streak:number,calm:boolean){
 const fast=calm?0:Math.max(0,Math.min(1,1-(ms-dsGrace(p)*.6)/4000));
 return (100+Math.round(fast*10)*10)*dsMultiplier(streak);
}
export const settled=(r:DsRun)=>r.log.length>r.pos;
/** `pick` is an option, or -1 to scroll past. */
export function answerPost(r:DsRun,pick:number,ms:number):DsRun{
 const p=r.posts[r.pos];
 if(!p||r.over||settled(r)||pick>=p.options.length)return r;
 const left=batteryAt(r,ms);if(left<=0)return dieOut(r);
 if(pick===p.answer){
  const streak=r.streak+1,likes=dsLikes(p,ms,streak,r.calm);
  return {...r,battery:Math.min(100,left+(p.charger?dsBigCharge:dsCharge)),likes:r.likes+likes,streak,bestStreak:Math.max(r.bestStreak,streak),log:[...r.log,{mark:'hit',likes,pick}]};
 }
 const battery=Math.max(0,left-(pick<0?dsSkip:r.calm?dsCalmMiss:dsMiss));
 return {...r,battery,streak:0,log:[...r.log,{mark:pick<0?'skip':'miss',likes:0,pick}],over:battery<=0};
}
/** The battery hit zero with a post still open. */
export const dieOut=(r:DsRun):DsRun=>r.over?r:{...r,battery:0,over:true};
export function nextPost(r:DsRun):DsRun{
 if(r.over||!settled(r))return r;
 return r.pos+1<r.posts.length?{...r,pos:r.pos+1}:{...r,over:true};
}
export const dsHits=(r:Pick<DsRun,'log'>)=>r.log.filter(l=>l.mark==='hit').length;
/** Got to the last post with some charge left. */
export const dsFinished=(r:DsRun)=>r.over&&r.battery>0;

/* ---------- The night ---------- */
/** Every run starts at 11 PM and a post takes four minutes of your night. */
export function dsClock(posts:number){
 const m=(23*60+posts*4)%1440,h=Math.floor(m/60);
 return `${h%12||12}:${String(m%60).padStart(2,'0')} ${h<12?'AM':'PM'}`;
}
const lines:Readonly<Record<number,string>>={15:'Midnight. It’s tomorrow now.',30:'1 AM. One more post.',45:'2 AM. You said one more.',60:'3 AM. Go to bed.',75:'4 AM. The birds are up.',90:'5 AM. Why are you like this?',105:'6 AM. That’s the sun.',120:'7 AM. Alarm in 5 minutes.',135:'8 AM. You have work.'};
/** Something the feed says when the hour turns. */
export const dsHourLine=(posts:number)=>lines[posts]??'';
/** 0 is late evening and 1 is full sunrise. */
export const dsDawn=(posts:number)=>Math.max(0,Math.min(1,(posts-60)/45));

/* ---------- Screen time: how each kind of post went ---------- */
export type DsScreenTime={kind:DsKind;right:number;seen:number};
export function screenTime(r:Pick<DsRun,'log'|'posts'>):DsScreenTime[]{
 const by=new Map<DsKind,DsScreenTime>();
 r.log.forEach((l,i)=>{const k=r.posts[i].kind,row=by.get(k)??{kind:k,right:0,seen:0};row.seen++;if(l.mark==='hit')row.right++;by.set(k,row);});
 return [...by.values()].sort((a,b)=>b.right/b.seen-a.right/a.seen||b.seen-a.seen);
}

/* ---------- Saved bests (this browser only), links and sharing ---------- */
export type DsBests=Partial<Record<PracticePool|`${PracticePool}-calm`,number>>;
const bestKey=(pool:PracticePool,calm:boolean)=>calm?`${pool}-calm` as const:pool;
export const dsBest=(b:DsBests,pool:PracticePool,calm:boolean)=>b[bestKey(pool,calm)]??0;
export function parseDsBests(raw:string|null|undefined):DsBests{
 const out:DsBests={};
 try{const d=JSON.parse(raw||'{}');for(const {value} of practicePools)for(const calm of [false,true]){const k=bestKey(value,calm),b=d?.bests?.[k];if(typeof b==='number'&&Number.isFinite(b)&&b>0)out[k]=Math.floor(b);}}catch{}
 return out;
}
export function saveDsBest(b:DsBests,r:Pick<DsRun,'pool'|'calm'|'likes'>):{bests:DsBests;isBest:boolean}{
 const isBest=r.likes>dsBest(b,r.pool,r.calm);
 return {bests:isBest?{...b,[bestKey(r.pool,r.calm)]:r.likes}:b,isBest};
}
export const dsChallengeUrl=(r:Pick<DsRun,'pool'|'seed'|'likes'|'calm'>)=>`${dsUrl}${r.pool}.${r.seed}.${r.likes}${r.calm?'&calm=1':''}`;
export const dsEnding=(r:DsRun)=>dsFinished(r)?r.calm?'You finished the feed.':'You reached the end of the internet.':r.calm?`Out of battery after ${r.log.length} ${r.log.length===1?'post':'posts'}.`:`Phone died at ${dsClock(r.log.length)}.`;
/** Spoiler-free: how far and how well, never which titles. */
export const dsShareText=(r:DsRun)=>`Three Clues · Doomscroll 📱\n${dsFinished(r)?'🔋':'🪫'} ${dsEnding(r)}\n❤️ ${r.likes.toLocaleString('en-US')} likes · ${dsHits(r)} right · ${r.bestStreak} in a row\nSame feed, your turn: ${dsChallengeUrl(r)}`;
export function dsCardData(r:DsRun,isBest:boolean):ShareCardData{
 return {kind:'scroll',mode:'DOOMSCROLL',subtitle:`${r.calm?'No clock · ':''}${practicePools.find(p=>p.value===r.pool)?.label??''}`,score:r.likes,scoreLabel:'LIKES',
  cells:r.log.length?r.log.map(l=>l.mark==='hit'?'hi':l.mark==='skip'?'mid':'miss'):['miss'],
  stats:[r.calm?{label:'POSTS',value:`${r.log.length}/${r.posts.length}`}:{label:dsFinished(r)?'LOGGED OFF':'PHONE DIED',value:dsClock(r.log.length)},{label:'RIGHT',value:String(dsHits(r))},{label:'BEST STREAK',value:String(r.bestStreak)}],
  badge:isBest&&r.likes>0?'NEW BEST':undefined,gridTitle:'POST BY POST',legend:[['hi','RIGHT'],['mid','SCROLLED'],['miss','WRONG']],tagline:'How late can you stay up?'};
}
