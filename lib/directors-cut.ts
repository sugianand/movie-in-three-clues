// Director's Cut: posters fly up, the director calls a rule, and you slice only the ones that fit.
// Pure rules only (no DOM, no clock): a seed deals the same scenes, flights and spins on every device.
import type {Movie} from './movie-bank.ts';
import {cleanCap,clueLeaks} from './cap.ts';
import {practicePools,shuffle,type PracticePool} from './practice.ts';
import {directorsOf,peopleOf,rsBank,sameFranchise,type RsTitle} from './redstring.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export const dcStorageKey='three-clues-cut-v1';
export const dcUrl='https://movie-in-three-clues.vercel.app/?cut=';
export const dcTakes=3,dcScenes=10;
export const dcPoints=100,dcComboBonus=50,dcCleanBonus=200,dcFrenzyPoints=50;
export const dcCluePoints=[300,200,100] as const;

/** One poster in the air. Times are ms from the start of the scene; x runs 0 to 1 across the stage, rise is how high it gets. */
export type DcFlight={id:number;fits:boolean;at:number;air:number;x0:number;x1:number;rise:number;spin:number;tilt:number};
export type DcRuleKind='title'|'number'|'language'|'year'|'star'|'director'|'clue'|'frenzy';
export type DcScene={kind:DcRuleKind;lead:string;rule:string;clues:string[];clueAt:number[];flights:DcFlight[];length:number};

/* ---------- Who fits a rule ---------- */
export type Rule={kind:DcRuleKind;lead:string;rule:string;fits:number[];not:()=>number[]};
const credits=new Map(rsBank.map(t=>[`${t.title}|${t.year}`,t]));
export const creditsOf=(m:Pick<Movie,'title'|'year'>):RsTitle|undefined=>credits.get(`${m.title}|${m.year}`);
const numberWord=/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|hundred|thousand|million|first|second|third|ek|do|teen|[ivx]+)\b/i;
export const oneWordTitle=(t:string)=>/^\p{L}+$/u.test(t);
/** A clear miss for "one word": at least two separate words, so hyphens and initials never start an argument. */
const manyWords=(t:string)=>t.split(/\s+/).filter(w=>/^\p{L}{2,}/u.test(w)).length>=2;

type Pool={well:number[];all:number[];noun:string};
type Rng=()=>number;
const one=<T,>(list:readonly T[],rng:Rng)=>list[Math.floor(rng()*list.length)];
const enough=4;

function titleRule(p:Pool,bank:readonly Movie[]):Rule[]{
 return [{kind:'title' as const,lead:'Cut the',rule:'One-word titles',fits:p.well.filter(i=>oneWordTitle(bank[i].title)),not:()=>p.well.filter(i=>manyWords(bank[i].title))},
  {kind:'number' as const,lead:'Cut titles with',rule:'A number',fits:p.all.filter(i=>/\d/.test(bank[i].title)),not:()=>p.well.filter(i=>!/\d/.test(bank[i].title)&&!numberWord.test(bank[i].title))}];
}
function languageRules(p:Pool,bank:readonly Movie[]):Rule[]{
 return [...new Set(p.well.map(i=>bank[i].language))].map(l=>({kind:'language' as const,lead:'Cut the',rule:`${l} ${p.noun}`,fits:p.well.filter(i=>bank[i].language===l),not:()=>p.well.filter(i=>bank[i].language!==l)}));
}
/** `gap` years of no man's land on the wrong side, so a near miss is never a coin toss. */
function yearRules(p:Pool,bank:readonly Movie[],gap:number,decades:boolean):Rule[]{
 const year=(i:number)=>bank[i].year,tv=p.noun==='shows',made=tv?'Cut shows that began':'Cut anything made',during=`${made} in the`;
 if(decades)return [[1990,'90s'],[2000,'2000s'],[2010,'2010s'],[2020,'2020s']].map(([from,rule])=>{const a=Number(from);return {kind:'year' as const,lead:during,rule:String(rule),fits:p.well.filter(i=>year(i)>=a&&year(i)<a+10),not:()=>p.well.filter(i=>year(i)<a-gap||year(i)>=a+10+gap)};});
 return [2000,2010,2015].flatMap(y=>[
  {kind:'year' as const,lead:made,rule:`Before ${y}`,fits:p.well.filter(i=>year(i)<y),not:()=>p.well.filter(i=>year(i)>=y+gap)},
  {kind:'year' as const,lead:`${made} in`,rule:`${y} or later`,fits:p.well.filter(i=>year(i)>=y),not:()=>p.well.filter(i=>year(i)<y-gap)}]);
}
function peopleRules(p:Pool,bank:readonly Movie[],role:'star'|'director',atLeast:number):Rule[]{
 const by=new Map<string,number[]>(),linked=new Map<string,number[]>();
 for(const i of p.all){
  const t=creditsOf(bank[i]);if(!t)continue;
  for(const n of new Set(role==='star'?t.cast:directorsOf(t)))(by.get(n)??by.set(n,[]).get(n)!).push(i);
  for(const n of peopleOf(t))(linked.get(n)??linked.set(n,[]).get(n)!).push(i);
 }
 return [...by].filter(([,ids])=>ids.length>=(bank[ids[0]].region==='indian'?enough:atLeast)).map(([name,fits])=>{
  const own=linked.get(name)??[],years=fits.map(i=>bank[i].year),from=Math.min(...years)-6,to=Math.max(...years)+6,region=bank[fits[0]].region;
  // Only titles with known credits can be a wrong answer, and never one from a series this person is part of.
  const not=()=>p.all.filter(i=>{const m=bank[i];return m.region===region&&m.year>=from&&m.year<=to&&!!creditsOf(m)&&!own.includes(i)&&!own.some(o=>sameFranchise(bank[o].title,m.title));});
  return {kind:role,lead:role==='star'?'Cut anything starring':'Cut anything directed by',rule:name,fits,not};
 });
}

/** Every rule this pool can ask about, sorted by kind. Short Fuse deals its questions from the same book. */
export type RuleBook=Record<'title'|'number'|'language'|'year'|'star'|'director',Rule[]>;
export function ruleBook(well:readonly number[],all:readonly number[],bank:readonly Movie[]):RuleBook{
 const p:Pool={well:[...well],all:[...all],noun:bank[well[0]]?.region==='tv'?'shows':'movies'},titles=titleRule(p,bank);
 return {title:[titles[0]],number:[titles[1]],language:languageRules(p,bank),year:[...yearRules(p,bank,4,false),...yearRules(p,bank,3,true)],star:peopleRules(p,bank,'star',6),director:peopleRules(p,bank,'director',5)};
}

/* ---------- Flights ---------- */
/** Where a poster is `t` ms into its own flight: x across the stage, y from 0 (below the stage) to its highest point and back. */
export function flightAt(f:Pick<DcFlight,'air'|'x0'|'x1'|'rise'|'spin'|'tilt'>,t:number){
 const u=t/f.air;
 return {x:f.x0+(f.x1-f.x0)*u,y:f.rise*4*u*(1-u),angle:f.tilt+f.spin*(u-.5)};
}
export const inAir=(f:Pick<DcFlight,'at'|'air'>,clock:number)=>clock>=f.at&&clock<f.at+f.air;

/** Throws a handful side by side: each gets its own lane, so posters in one burst never hide each other. */
function burst(ids:readonly {id:number;fits:boolean}[],at:number,air:number,rng:Rng):DcFlight[]{
 const lanes=shuffle(ids.map((_,i)=>ids.length>1?i/(ids.length-1):.5),rng);
 return ids.map(({id,fits},i)=>{
  const x=.02+lanes[i]*.96;
  return {id,fits,at:Math.round(at+i*130),air:Math.round(air*(.94+rng()*.12)),x0:x+(.5-x)*.2*rng(),x1:x,rise:.62+rng()*.26,spin:(rng()-.5)*.7,tilt:(rng()-.5)*.24};
 });
}
const sceneEnd=(flights:readonly DcFlight[])=>Math.max(...flights.map(f=>f.at+f.air));

function ruleScene(r:Rule,wrong:number[],index:number,used:Set<number>,rng:Rng):DcScene{
 const fresh=(ids:number[],n:number)=>{const s=shuffle(ids,rng);return [...s.filter(i=>!used.has(i)),...s.filter(i=>used.has(i))].slice(0,n);};
 const nFit=Math.min(r.fits.length,index<2?4:index<6?5:6),nNot=index<2?3:index<6?4:5;
 const fits=fresh(r.fits,nFit).map(id=>({id,fits:true})),not=fresh(wrong,nNot).map(id=>({id,fits:false}));
 for(const {id} of [...fits,...not])used.add(id);
 // Every burst opens with one that fits, so there is always something to cut.
 const size=3,count=Math.ceil((fits.length+not.length)/size),first=fits.splice(0,count),rest=shuffle([...fits,...not],rng),air=3500-index*110,flights:DcFlight[]=[];
 for(let b=0,at=0;b<count;b++){
  const hand=[...first.slice(b,b+1),...rest.splice(0,size-1)];
  flights.push(...burst(shuffle(hand,rng),at,air,rng));at+=air*.62;
 }
 return {kind:r.kind,lead:r.lead,rule:r.rule,clues:[],clueAt:[],flights,length:sceneEnd(flights)};
}
const cluesFor=(m:Movie)=>m.clues.filter(c=>!/Title hint:/.test(c)).map(c=>c.replace(/\.\.$/,'.'));
/** One right poster hides in every burst. The next clue lands before the next throw. */
function clueScene(p:Pool,bank:readonly Movie[],index:number,used:Set<number>,rng:Rng):DcScene|null{
 for(const id of shuffle(p.well.filter(i=>!used.has(i)),rng)){
  const m=bank[id],clues=cluesFor(m);
  if(clues.length<3||clues.some(c=>clueLeaks(m,c)))continue;
  const not=shuffle(p.well.filter(i=>i!==id&&!used.has(i)&&clues.every(c=>cleanCap(bank[i],m,c))),rng).slice(0,6);
  if(not.length<6)continue;
  for(const i of [id,...not])used.add(i);
  const air=3700-index*70,flights:DcFlight[]=[],clueAt:number[]=[];
  for(let round=0,at=0;round<3;round++){
   clueAt.push(at);
   const mates=shuffle(not,rng).slice(0,2).map(i=>({id:i,fits:false}));
   flights.push(...burst(shuffle([{id,fits:true},...mates],rng),at+(round?1300:0),air,rng));
   at=sceneEnd(flights)-250;
  }
  return {kind:'clue',lead:'Cut the one this is about',rule:'',clues,clueAt,flights,length:sceneEnd(flights)};
 }
 return null;
}
function frenzyScene(p:Pool,used:Set<number>,rng:Rng):DcScene{
 const ids=shuffle(p.well.filter(i=>!used.has(i)),rng).slice(0,24),flights:DcFlight[]=[];
 for(let b=0;b*4<ids.length;b++)flights.push(...burst(ids.slice(b*4,b*4+4).map(id=>({id,fits:true})),b*1050,2700,rng));
 return {kind:'frenzy',lead:'That’s a wrap',rule:'Cut everything',clues:[],clueAt:[],flights,length:sceneEnd(flights)};
}

/** `well` is the curated pool (stable order); `all` adds every other title with a poster. */
export function buildScenes(well:readonly number[],all:readonly number[],bank:readonly Movie[],seed:string):DcScene[]{
 const rng=seededRng(`cut:${seed}`),once=(ids:readonly number[])=>{const seen=new Set<string>();return ids.filter(i=>!seen.has(bank[i].title)&&!!seen.add(bank[i].title));};
 const p:Pool={well:once(well),all:once(all),noun:bank[well[0]]?.region==='tv'?'shows':'movies'};
 const used=new Set<number>(),called=new Set<string>(),out:DcScene[]=[];
 const good=(rules:Rule[])=>rules.filter(r=>r.fits.length>=enough&&!called.has(r.rule));
 const years=(gap:number,decades:boolean)=>good(yearRules(p,bank,gap,decades)),easy=()=>good([...titleRule(p,bank),...languageRules(p,bank)]);
 const people=(role:'star'|'director',n:number)=>good(peopleRules(p,bank,role,n));
 const plan:(()=>Rule[]|null)[]=[easy,()=>people('star',7),()=>null,()=>years(4,false),()=>people('director',5),()=>null,()=>people('star',5),()=>years(3,true),()=>null];
 for(const [i,step] of plan.entries()){
  let rules=step();
  if(rules===null){const s=clueScene(p,bank,i,used,rng);if(s){out.push(s);continue;}rules=[];}
  // TV has no credits to ask about, so those scenes fall back to years, languages and titles.
  if(!rules.length)rules=[...easy(),...years(2,i%2===1)];
  // Pick the kind first, so a long list of years never crowds out the languages.
  const kind=one([...new Set(rules.map(r=>r.kind))],rng);
  // Same idea for people: a mixed reel calls Indian names as often as Hollywood ones, whoever has more titles.
  const sides=[...new Set(rules.filter(r=>r.kind===kind).map(r=>bank[r.fits[0]].region))],side=one(sides,rng),isName=kind==='star'||kind==='director';
  for(const rule of [...shuffle(rules.filter(r=>r.kind===kind&&(!isName||bank[r.fits[0]].region===side)),rng),...rules.filter(r=>r.kind!==kind)]){
   const wrong=rule.not();if(wrong.length<5)continue;
   called.add(rule.rule);out.push(ruleScene(rule,wrong,i,used,rng));break;
  }
 }
 out.push(frenzyScene(p,used,rng));
 return out;
}

/* ---------- Scoring ---------- */
export type DcCut={scene:number;id:number;fits:boolean;gain:number};
export type DcRun={pool:PracticePool;seed:string;still:boolean;scenes:DcScene[];scene:number;cuts:DcCut[];points:number;streak:number;bestStreak:number;takes:number;clean:boolean[];over:boolean};
export function startCut(pool:PracticePool,seed:string,scenes:DcScene[],still=false):DcRun{
 // The closing frenzy is all about speed, so the still version ends on the last clue.
 return {pool,seed,still,scenes:still?scenes.filter(s=>s.kind!=='frenzy'):scenes,scene:0,cuts:[],points:0,streak:0,bestStreak:0,takes:dcTakes,clean:[],over:false};
}
export const dcMultiplier=(streak:number)=>streak>=15?4:streak>=9?3:streak>=4?2:1;
export const wasCut=(r:Pick<DcRun,'cuts'|'scene'>,id:number)=>r.cuts.some(c=>c.scene===r.scene&&c.id===id);
/** `nth` counts the posters one swipe has gone through (1 is the first). `clue` is 0 to 2 in a clue scene. */
export function cutPoster(r:DcRun,id:number,o:{nth?:number;clue?:number}={}):DcRun{
 const s=r.scenes[r.scene],f=s?.flights.find(x=>x.id===id);
 if(!s||!f||r.over||wasCut(r,id))return r;
 if(!f.fits){
  const takes=r.takes-1;
  return {...r,cuts:[...r.cuts,{scene:r.scene,id,fits:false,gain:0}],streak:0,takes,over:takes<=0};
 }
 const streak=r.streak+1,nth=Math.max(1,Math.floor(o.nth??1));
 const gain=s.kind==='clue'?dcCluePoints[Math.max(0,Math.min(2,o.clue??0))]:s.kind==='frenzy'?dcFrenzyPoints*nth:dcPoints*dcMultiplier(streak)+dcComboBonus*(nth-1);
 return {...r,cuts:[...r.cuts,{scene:r.scene,id,fits:true,gain}],points:r.points+gain,streak,bestStreak:Math.max(r.bestStreak,streak)};
}
export const fitting=(s:Pick<DcScene,'flights'>)=>[...new Set(s.flights.filter(f=>f.fits).map(f=>f.id))];
export const sceneCuts=(r:Pick<DcRun,'cuts'>,scene:number)=>r.cuts.filter(c=>c.scene===scene);
/** Nothing that fits is left to cut. */
export const sceneDone=(r:DcRun)=>{const s=r.scenes[r.scene];return !!s&&fitting(s).every(id=>wasCut(r,id));};
/** A poster that fits fell back down uncut. */
export const letFall=(r:DcRun):DcRun=>r.streak?{...r,streak:0}:r;
/** Closes the scene: everything that fits and nothing else pays the clean bonus. */
export function wrapScene(r:DcRun):DcRun{
 if(r.over||!r.scenes[r.scene])return r;
 const clean=sceneDone(r)&&sceneCuts(r,r.scene).every(c=>c.fits),last=r.scene>=r.scenes.length-1;
 const paid=clean&&r.scenes[r.scene].kind!=='clue';
 return {...r,points:r.points+(paid?dcCleanBonus:0),clean:[...r.clean,clean],scene:last?r.scene:r.scene+1,over:last};
}
export const dcHits=(r:Pick<DcRun,'cuts'>)=>r.cuts.filter(c=>c.fits).length;
export const dcFinished=(r:DcRun)=>r.over&&r.takes>0;
/** Why a poster was the wrong one to cut, in a few words. */
export function wrongBecause(s:Pick<DcScene,'kind'>,m:Pick<Movie,'title'|'year'|'language'>):string{
 const t=creditsOf(m);
 return s.kind==='year'?`${m.year}`:s.kind==='language'?m.language:s.kind==='star'&&t?`Stars ${t.cast.slice(0,2).join(' and ')}`:s.kind==='director'&&t?`By ${t.director}`:s.kind==='title'?'More than one word':s.kind==='number'?'No number':'Wrong one';
}

/* ---------- The blade ---------- */
export type Pt={x:number;y:number};
/** Turns a stage point into the poster's own frame: centre at 0,0 and not rotated. */
export function toLocal(p:Pt,c:Pt&{angle:number}):Pt{const dx=p.x-c.x,dy=p.y-c.y,k=Math.cos(-c.angle),s=Math.sin(-c.angle);return {x:dx*k-dy*s,y:dx*s+dy*k};}
/** Does the segment a-b cross a w by h box centred on 0,0? */
export function crosses(a:Pt,b:Pt,w:number,h:number):boolean{
 let t0=0,t1=1;const dx=b.x-a.x,dy=b.y-a.y;
 for(const [p,q] of [[-dx,a.x+w/2],[dx,w/2-a.x],[-dy,a.y+h/2],[dy,h/2-a.y]]){
  if(p===0){if(q<0)return false;continue;}
  const t=q/p;if(p<0){if(t>t1)return false;if(t>t0)t0=t;}else{if(t<t0)return false;if(t<t1)t1=t;}
 }
 return true;
}
/** Splits a w by h box along the line through `at` with direction `dir`. Both halves always have some area. */
export function splitBox(w:number,h:number,at:Pt,dir:Pt):[Pt[],Pt[]]{
 const len=Math.hypot(dir.x,dir.y),n=len?{x:-dir.y/len,y:dir.x/len}:{x:.5,y:Math.sqrt(.75)};
 // Pull the line towards the middle, so a nick at the corner still makes a satisfying cut.
 const o={x:at.x*.35,y:at.y*.35},side=(p:Pt)=>(p.x-o.x)*n.x+(p.y-o.y)*n.y;
 const box=[{x:-w/2,y:-h/2},{x:w/2,y:-h/2},{x:w/2,y:h/2},{x:-w/2,y:h/2}],a:Pt[]=[],b:Pt[]=[];
 box.forEach((p,i)=>{
  const q=box[(i+1)%4],sp=side(p),sq=side(q);
  (sp>=0?a:b).push(p);
  if(sp>=0!==sq>=0){const t=sp/(sp-sq),m={x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t};a.push(m);b.push(m);}
 });
 return [a,b];
}

/* ---------- Saved bests (this browser only), links and sharing ---------- */
export type DcBests=Partial<Record<PracticePool|`${PracticePool}-still`,number>>;
const bestKey=(pool:PracticePool,still:boolean)=>still?`${pool}-still` as const:pool;
export const dcBest=(b:DcBests,pool:PracticePool,still:boolean)=>b[bestKey(pool,still)]??0;
export function parseDcBests(raw:string|null|undefined):DcBests{
 const out:DcBests={};
 try{const d=JSON.parse(raw||'{}');for(const {value} of practicePools)for(const still of [false,true]){const k=bestKey(value,still),b=d?.bests?.[k];if(typeof b==='number'&&Number.isFinite(b)&&b>0)out[k]=Math.floor(b);}}catch{}
 return out;
}
export function saveDcBest(b:DcBests,r:Pick<DcRun,'pool'|'still'|'points'>):{bests:DcBests;isBest:boolean}{
 const isBest=r.points>dcBest(b,r.pool,r.still);
 return {bests:isBest?{...b,[bestKey(r.pool,r.still)]:r.points}:b,isBest};
}
export const dcChallengeUrl=(r:Pick<DcRun,'pool'|'seed'|'points'|'still'>)=>`${dcUrl}${r.pool}.${r.seed}.${r.points}${r.still?'&still=1':''}`;
export type DcMark='clean'|'some'|'none';
/** One mark per scene. A scene cut short by the last lost take counts as it stood. */
export function dcMarks(r:DcRun):DcMark[]{
 return r.scenes.slice(0,r.scene+1).map((_,i)=>r.clean[i]?'clean':sceneCuts(r,i).some(c=>c.fits)?'some':'none');
}
/** Spoiler-free: how each scene went, never which posters or rules. */
export function dcShareText(r:DcRun){
 const marks=dcMarks(r).map(m=>m==='clean'?'🟩':m==='some'?'🟨':'🟥').join('');
 return `Three Clues · Director’s Cut ✂️\n${marks}\n${r.points} pts · ${dcHits(r)} posters sliced · ${r.bestStreak} in a row\nSame posters, your turn: ${dcChallengeUrl(r)}`;
}
export function dcCardData(r:DcRun,isBest:boolean):ShareCardData{
 const marks=dcMarks(r);
 return {kind:'cut',mode:'DIRECTOR’S CUT',subtitle:`${r.still?'Still frames · ':''}${practicePools.find(p=>p.value===r.pool)?.label??''}`,score:r.points,scoreLabel:'POINTS',
  cells:marks.map(m=>m==='clean'?'hi':m==='some'?'mid':'miss'),
  stats:[{label:'SLICED',value:String(dcHits(r))},{label:'BEST STREAK',value:String(r.bestStreak)},{label:'CLEAN SCENES',value:`${marks.filter(m=>m==='clean').length}/${r.scenes.length}`}],
  badge:isBest&&r.points>0?'NEW BEST':undefined,gridTitle:'SCENE BY SCENE',legend:[['hi','CLEAN'],['mid','SOME'],['miss','NONE']],tagline:'Think you’re sharper?'};
}
