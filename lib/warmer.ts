// Getting Warmer: a hidden movie and ten guesses. Every guess comes back as a temperature, with the reasons it is that warm.
// Pure rules only (no DOM, no clock). Heat comes from the stored credits: year, genre, language, billed cast and director.
import famous from '../data/famous-credits.json' with {type:'json'};
import {movies} from './game.ts';
import {shuffle} from './practice.ts';
import {directorsOf,peopleOf,rsBank,type RsTitle} from './redstring.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';
import {titleCode} from './tic-tac-show.ts';
import {nearTitle,sameTitle,titleKey} from './title-match.ts';

export type WmTitle=RsTitle&{genre:string;language:string;aliases:string[];character?:string;plot?:string};
const snapshot=rsBank as readonly WmTitle[];
/**
 * The snapshot leaves out the 146 best known titles (the first list this game had), and those are the first ones anybody types.
 * Their main cast, director and genre live in data/famous-credits.json, kept apart so boards and deals built on the snapshot never move.
 */
export const wmBank:readonly WmTitle[]=[...snapshot,...(famous as Pick<WmTitle,'title'|'year'|'director'|'cast'|'genre'>[]).map(f=>{
 const m=movies.find(x=>x.title===f.title&&x.year===f.year)!;
 return {...f,region:m.region,language:m.language,aliases:m.aliases,plot:m.clues[1]};
})];
export const wmStorageKey='three-clues-warm-v1';
export const wmUrl='https://movie-in-three-clues.vercel.app/?warm=';
export const wmGuesses=10,wmTop=1000,wmWrong=80,wmFloor=100;
/** Three clues, frozen in ice: what a plot or a character gives away, the shape of the title, and six posters with the answer among them. */
export const wmIce=[{label:'Who’s in it',cost:100,after:0},{label:'First letters',cost:100,after:0},{label:'Line-up of six',cost:200,after:4}] as const;

/* ---------- Typing a title ---------- */
const flat=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f’'.:,!?]/g,'').replace(/[–—-]/g,' ').trim().replace(/\s+/g,' ');
const names=wmBank.map(t=>[t.title,...t.aliases].map(n=>({key:titleKey(n),plain:flat(n)})));
/** Titles that match what has been typed so far, best first. */
export function findTitles(text:string,max=5):number[]{
 const q=flat(text),key=titleKey(text);if(!q||q.length<2&&!names.some(n=>n[0].plain===q))return [];
 const rank=(n:typeof names[number][number])=>n.plain===q?0:sameTitle(n.key,key)?.5:n.plain.startsWith(q)||n.plain.startsWith(`the ${q}`)?1:n.plain.includes(` ${q}`)?2:n.plain.includes(q)?3:nearTitle(key,n.key)?4:9;
 return names.map((n,i)=>[Math.min(...n.map(rank)),i] as const).filter(([r])=>r<9).sort((a,b)=>a[0]-b[0]||wmBank[a[1]].title.length-wmBank[b[1]].title.length||a[1]-b[1]).slice(0,max).map(([,i])=>i);
}

/* ---------- Where the answer comes from ---------- */
export const wmLevels=[{value:'hits',label:'Big hits'},{value:'indian',label:'Indian hits'},{value:'deep',label:'Anything goes'}] as const;
export type WmLevel=typeof wmLevels[number]['value'];
const ids=(ok:(t:WmTitle)=>boolean)=>wmBank.flatMap((t,i)=>ok(t)?[i]:[]);
/** The film snapshot lists the best known titles first, either side of 2010, so the top of both halves is the easy pool. */
export const wmPools:Record<WmLevel,readonly number[]>={
 hits:[...ids(t=>t.region==='hollywood').filter(i=>i>=snapshot.length),...ids(t=>t.region==='hollywood'&&t.year<2010).slice(0,150),...ids(t=>t.region==='hollywood'&&t.year>=2010).slice(0,150)],
 indian:ids(t=>t.region==='indian'),
 deep:wmBank.map((_,i)=>i),
};
/** `me` is a movie somebody picked for a friend; its code stands for the title without spelling it. */
export type WmHunt={level:WmLevel|'me';code:string;target:number};
const byCode=new Map(wmBank.map((t,i)=>[titleCode(t.title),i]));
export function wmAnswer(h:Pick<WmHunt,'level'|'code'>):number{
 if(h.level==='me')return byCode.get(h.code)??-1;
 const pool=wmPools[h.level];return pool[Math.floor(seededRng(`warm:${h.level}:${h.code}`)()*pool.length)];
}
export const hideTitle=(id:number):WmHunt=>({level:'me',code:titleCode(wmBank[id].title),target:0});
export const wmLink=(h:WmHunt)=>`${wmUrl}${h.level}.${h.code}.${h.target}`;
/** Reads the value of `?warm=`. Null for anything that does not lead to a movie. */
export function parseWmLink(raw:string|null|undefined):WmHunt|null{
 const m=/^(hits|indian|deep|me)\.([a-z0-9]{4,12})\.(\d{1,4})$/.exec(raw??'');if(!m)return null;
 const h:WmHunt={level:m[1] as WmHunt['level'],code:m[2],target:Math.min(wmTop,Number(m[3]))};
 return wmAnswer(h)<0?null:h;
}

/* ---------- Heat ---------- */
export const genresOf=(t:Pick<WmTitle,'genre'>)=>t.genre.split(/\s*\/\s*/).filter(Boolean);
export type WmReading={
 id:number;deg:number;
 /** 1 when the answer came out later than the guess, -1 when earlier, 0 for the same year. */
 when:-1|0|1;near:boolean;
 genres:string[];people:string[];sameLanguage:boolean;hit:boolean;
};
const crewHeat=[0,24,35,42];
/** How warm one title is when another is the answer. Only the answer itself reads 100. */
export function readHeat(id:number,target:number):WmReading{
 const g=wmBank[id],t=wmBank[target],gap=t.year-g.year,tg=genresOf(t),gg=genresOf(g),tp=peopleOf(t);
 const genres=gg.filter(x=>tg.includes(x)),people=[...peopleOf(g)].filter(x=>tp.has(x)),sameLanguage=g.language===t.language;
 const raw=28*Math.max(0,1-Math.abs(gap)/24)+24*genres.length/Math.max(gg.length,tg.length)+crewHeat[Math.min(3,people.length)]+6,near=sameLanguage?1:g.region===t.region?.85:.5;
 return {id,deg:id===target?100:Math.max(1,Math.min(99,Math.round(raw*near))),when:Math.sign(gap) as -1|0|1,near:Math.abs(gap)<=2,genres,people,sameLanguage,hit:id===target};
}
export const wmBands=[
 {from:0,label:'Freezing',mark:'🧊'},{from:18,label:'Cold',mark:'🟦'},{from:34,label:'Lukewarm',mark:'🟪'},{from:50,label:'Warm',mark:'🟧'},{from:66,label:'Hot',mark:'🔥'},{from:84,label:'On fire',mark:'🔥'},{from:100,label:'Found it',mark:'🎯'},
] as const;
export const bandOf=(deg:number)=>[...wmBands].reverse().find(b=>deg>=b.from)??wmBands[0];

/* ---------- Colour: the same blue to yellow scale for the numbers and the heat camera ---------- */
type Rgb=readonly [number,number,number];
type Stop=readonly [number,Rgb];
const mix=(stops:readonly Stop[],at:number):Rgb=>{
 const x=Math.max(0,Math.min(1,at)),i=Math.max(1,stops.findIndex(s=>s[0]>=x)),[a,ca]=stops[i-1],[b,cb]=stops[i],k=(x-a)/(b-a);
 return [0,1,2].map(n=>Math.round(ca[n]+(cb[n]-ca[n])*k)) as unknown as Rgb;
};
const ink:readonly Stop[]=[[0,[127,230,255]],[.25,[118,163,255]],[.45,[186,134,255]],[.62,[255,106,174]],[.78,[255,132,60]],[.9,[255,180,40]],[1,[255,232,96]]];
const lens:readonly Stop[]=[[0,[4,6,26]],[.18,[22,24,104]],[.36,[98,20,156]],[.54,[214,34,122]],[.72,[255,106,32]],[.88,[255,202,52]],[1,[255,252,224]]];
/** Text and bar colour for a temperature. Every one is light enough for dark text on top. */
export const heatInk=(deg:number)=>`rgb(${mix(ink,deg/100).join(',')})`;
/** One pixel of the heat camera: `light` is how bright the poster is there, `heat` how warm the hunt is, both 0 to 1. */
export const lensColor=(light:number,heat:number)=>mix(lens,light*(.2+.8*Math.min(1,heat*1.12))+heat*.05);
/** The camera sharpens as the best guess gets warmer: shapes at 60, a face at 80, never a title you can simply read. */
export const lensColumns=(best:number)=>Math.round(5+Math.pow(Math.max(0,Math.min(100,best))/100,2.4)*26);

/* ---------- Playing it ---------- */
export type WmMove={guess:number}|{ice:0|1|2};
export type WmState={guesses:WmReading[];ice:boolean[];/** The first cube’s text, fixed when it melts so later guesses never change it. */who:string;lineup:number[];end:'found'|'lost'|null};
export const startWm=():WmState=>({guesses:[],ice:[false,false,false],who:'',lineup:[],end:null});
export const bestOf=(s:Pick<WmState,'guesses'>)=>s.guesses.reduce((m,g)=>Math.max(m,g.deg),0);
export const canMelt=(s:WmState,k:number)=>!s.end&&k in wmIce&&!s.ice[k]&&s.guesses.length>=wmIce[k].after;
/** A move the rules don't allow hands back the same state. */
export function playWm(h:WmHunt,s:WmState,m:WmMove):WmState{
 if(s.end)return s;
 const target=wmAnswer(h);
 if('ice' in m){
  if(!canMelt(s,m.ice))return s;
  return {...s,ice:s.ice.map((x,i)=>x||i===m.ice),who:m.ice===0?castClue(target,wmFacts(s).people):s.who,lineup:m.ice===2?lineUp(h,s,target):s.lineup};
 }
 if(!wmBank[m.guess]||s.guesses.some(g=>g.id===m.guess))return s;
 const guesses=[...s.guesses,readHeat(m.guess,target)];
 return {...s,guesses,end:m.guess===target?'found':guesses.length>=wmGuesses?'lost':null};
}
/** What the hunt is worth right now, or was worth when it ended. */
export function wmPoints(s:WmState):number{
 if(s.end==='lost')return 0;
 const wrong=s.guesses.filter(g=>!g.hit).length,ice=wmIce.reduce((n,c,i)=>n+(s.ice[i]?c.cost:0),0);
 return Math.max(wmFloor,wmTop-wrong*wmWrong-ice);
}
/** The answer and five warm titles that have not been tried, so what you already know does the sorting. */
function lineUp(h:WmHunt,s:WmState,target:number):number[]{
 const rng=seededRng(`warm:six:${h.level}:${h.code}`),pool=h.level==='me'?wmPools[wmBank[target].region==='indian'?'indian':'deep']:wmPools[h.level];
 const warm=pool.filter(id=>id!==target&&!s.guesses.some(g=>g.id===id)).map(id=>[readHeat(id,target).deg,id]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).slice(0,24).map(x=>x[1]);
 return shuffle([target,...shuffle(warm,rng).slice(0,5)],rng);
}
/** Four titles to try when nothing comes to mind. One is always lukewarm or better, and the answer is never among them. */
export function wmIdeas(h:WmHunt,s:WmState,pictured:(id:number)=>boolean=()=>true):number[]{
 const target=wmAnswer(h),rng=seededRng(`warm:try:${h.level}:${h.code}:${s.guesses.length}`),tried=new Set([target,...s.guesses.map(g=>g.id),...s.lineup]);
 const pool=shuffle(wmPools[h.level==='indian'?'indian':'hits'].filter(id=>!tried.has(id)&&pictured(id)),rng);
 const all=h.level==='me'&&wmBank[target].region==='indian'?shuffle([...pool.slice(0,30),...wmPools.indian.filter(id=>!tried.has(id)&&pictured(id))],rng):pool;
 const warm=all.find(id=>{const d=readHeat(id,target).deg;return d>=38&&d<80;});
 return shuffle([...(warm===undefined?[]:[warm]),...all.filter(id=>id!==warm)].slice(0,4),rng);
}

/* ---------- What you can work out ---------- */
export const wmYears:readonly [number,number]=[Math.min(...wmBank.map(t=>t.year)),Math.max(...wmBank.map(t=>t.year))];
export type WmFacts={from:number;to:number;genres:string[];not:string[];people:string[];language:string|null};
/** Everything the guesses have proved so far. Nothing here goes beyond what the readings already said. */
export function wmFacts(s:Pick<WmState,'guesses'>):WmFacts{
 let [from,to]=wmYears,language:string|null=null;const genres=new Set<string>(),not=new Set<string>(),people=new Set<string>();
 for(const g of s.guesses){
  const t=wmBank[g.id];
  if(g.when>=0)from=Math.max(from,t.year+g.when);
  if(g.when<=0)to=Math.min(to,t.year+g.when);
  if(g.near){from=Math.max(from,t.year-2);to=Math.min(to,t.year+2);}
  else if(g.when>0)from=Math.max(from,t.year+3);else to=Math.min(to,t.year-3);
  for(const x of genresOf(t))(g.genres.includes(x)?genres:not).add(x);
  g.people.forEach(p=>people.add(p));
  language=g.sameLanguage?t.language:language??`Not ${t.language}`;
 }
 return {from,to,genres:[...genres],not:[...not],people:[...people],language};
}
/** First letters only: "T__ D___ K_____". Digits and punctuation stay, because they are half the fun. */
export const titleShape=(title:string)=>title.split(/\s+/).map(w=>w.replace(/[\p{L}]+/gu,x=>x[0]+'_'.repeat(x.length-1))).join(' ');
/** The first ice cube. A billed name is only worth paying for if the guesses have not already found it. */
export function castClue(target:number,known:readonly string[]):string{
 const t=wmBank[target],fresh=[...t.cast,...directorsOf(t)].filter(n=>!known.includes(n)),name=fresh[1]??fresh[0];
 const lead=(t.character??'').toLowerCase(),named=t.title.toLowerCase(),parts=(v:string)=>v.split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>2&&w!=='the');
 // Half of Hollywood names the film after the lead, and that name is not a clue.
 const giveaway=parts(lead).some(w=>named.includes(w))||parts(named).some(w=>lead.includes(w));
 const who=name?t.cast.includes(name)?`${name} is in it.`:`${name} directed it.`:'';
 return t.plot??`${t.character&&!giveaway?`One of the leads is called ${t.character}. `:''}${who}`.trim();
}

/* ---------- What this device remembers ---------- */
export type WmOpen={hunt:WmHunt;moves:WmMove[]};
export type WmSave={level:WmLevel;bests:Partial<Record<WmLevel,number>>;streak:number;top:number;seen:string[];open:WmOpen|null};
export const encodeWm=(moves:readonly WmMove[])=>moves.map(m=>'ice' in m?`i${m.ice}`:titleCode(wmBank[m.guess].title)).join('-');
export function decodeWm(raw:unknown):WmMove[]|null{
 if(raw==='')return [];
 if(typeof raw!=='string'||raw.length>80)return null;
 const out:WmMove[]=[];
 for(const p of raw.split('-')){
  if(/^i[012]$/.test(p)){out.push({ice:Number(p[1]) as 0|1|2});continue;}
  const id=byCode.get(p);if(id===undefined)return null;out.push({guess:id});
 }
 return out;
}
/** Null when a move in the list could not have happened. */
export function replayWm(h:WmHunt,moves:readonly WmMove[]):WmState|null{
 let s=startWm();for(const m of moves){const n=playWm(h,s,m);if(n===s)return null;s=n;}return s;
}
const isLevel=(v:unknown):v is WmLevel=>wmLevels.some(l=>l.value===v);
const whole=(v:unknown,max:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(max,Math.floor(v))):0;
export function parseWmSave(raw:string|null|undefined):WmSave{
 const blank:WmSave={level:'hits',bests:{},streak:0,top:0,seen:[],open:null};
 try{
  const d=JSON.parse(raw||'{}')??{},hunt=parseWmLink(d.open?.hunt),moves=hunt?decodeWm(d.open.moves):null,at=hunt&&moves?.length?replayWm(hunt,moves):null;
  return {level:isLevel(d.level)?d.level:'hits',
   bests:Object.fromEntries(wmLevels.flatMap(l=>{const n=whole(d.bests?.[l.value],wmTop);return n?[[l.value,n]]:[];})),
   streak:whole(d.streak,9999),top:whole(d.top,9999),seen:(Array.isArray(d.seen)?d.seen:[]).filter((x:unknown)=>typeof x==='string').slice(0,60),
   open:at&&!at.end?{hunt:hunt!,moves:moves!}:null};
 }catch{return blank;}
}
export const writeWmSave=(s:WmSave)=>JSON.stringify({...s,open:s.open&&{hunt:`${s.open.hunt.level}.${s.open.hunt.code}.${s.open.hunt.target}`,moves:encodeWm(s.open.moves)}});
/** Closes a hunt: the streak counts finds in a row, and a movie picked by a friend never sets a best. */
export function finishWm(save:WmSave,h:WmHunt,s:WmState):{save:WmSave;isBest:boolean}{
 const points=wmPoints(s),streak=s.end==='found'?save.streak+1:0,own=h.level!=='me',was=own?save.bests[h.level as WmLevel]??0:0,isBest=own&&points>was;
 return {isBest,save:{...save,open:null,streak,top:Math.max(save.top,streak),bests:isBest?{...save.bests,[h.level]:points}:save.bests,seen:[titleCode(wmBank[wmAnswer(h)].title),...save.seen].slice(0,60)}};
}
/** A hunt for a title this device has not had lately. */
export function newHunt(level:WmLevel,seen:readonly string[],seed:()=>string):WmHunt{
 const block=new Set(seen.slice(0,Math.floor(wmPools[level].length/2)));let h:WmHunt={level,code:seed(),target:0};
 for(let i=0;i<40&&block.has(titleCode(wmBank[wmAnswer(h)].title));i++)h={...h,code:seed()};
 return h;
}

/* ---------- Sharing ---------- */
export const wmTrail=(s:Pick<WmState,'guesses'>)=>s.guesses.map(g=>bandOf(g.deg).mark).join('');
const plural=(n:number,one:string)=>`${n} ${one}${n===1?'':one==='guess'?'es':'s'}`;
/** Temperatures only, never a title. */
export function wmShareText(h:WmHunt,s:WmState):string{
 const ice=s.ice.filter(Boolean).length,points=wmPoints(s);
 return `Three Clues · Getting Warmer\n${s.end==='found'?`Found it in ${plural(s.guesses.length,'guess')}`:`It went cold on me. Best: ${bestOf(s)}°`}${ice?`, ${plural(ice,'clue')} melted`:''}\n${wmTrail(s)}\nSame movie, your turn:\n${wmLink({...h,target:points})}`;
}
export const wmHideText=(h:WmHunt)=>`I’m thinking of a movie 🧊\nTen guesses. Every one tells you how warm you are.\n${wmLink(h)}`;
export function wmCardData(h:WmHunt,s:WmState,isBest:boolean):ShareCardData{
 const found=s.end==='found';
 return {kind:'warm',mode:'GETTING WARMER',subtitle:h.level==='me'?'A movie a friend picked':wmLevels.find(l=>l.value===h.level)!.label,score:wmPoints(s),scoreLabel:'POINTS',
  cells:s.guesses.map(g=>g.hit?'hi':g.deg>=50?'low':g.deg>=34?'mid':'miss'),
  stats:[{label:found?'FOUND IN':'WARMEST',value:found?plural(s.guesses.length,'guess').toUpperCase():`${bestOf(s)}°`},{label:'CLUES MELTED',value:`${s.ice.filter(Boolean).length} OF 3`}],
  badge:isBest?'NEW BEST':undefined,gridTitle:'GUESS BY GUESS',legend:[['hi','FOUND'],['low','WARM'],['mid','MILD'],['miss','COLD']],tagline:found?'How warm can you get?':'Think you can find it?'};
}
