// Star Hop: get from one movie to another by hopping through the people they share. Pick a name, pick another of their movies, repeat.
// Pure rules only (no DOM, no clock): the screen says how many seconds went by. Links come from the credits on file, so only billed cast and directors count.
import {peopleOf} from './redstring.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';
import {titleCode} from './tic-tac-show.ts';
import {wmBank,wmPools} from './warmer.ts';

export const shStorageKey='three-clues-hop-v1';
export const shUrl='https://movie-in-three-clues.vercel.app/?hop=';
/** The shortest route pays 1,000. Every hop over it, and every time you ask the navigator, costs 100. Speed adds up to half as much again. */
export const shTop=1000,shCost=100,shFloor=100,shSpeed=.5,shSecsPerHop=30;

/* ---------- The web: movies joined by the people in them ---------- */
export type HopWeb={ids:readonly number[];has:(id:number)=>boolean;/** Names on this movie that lead somewhere else, in billing order. */namesOf:(id:number)=>readonly string[];/** Every movie a name is in, oldest first. */filmsOf:(name:string)=>readonly number[];near:(id:number)=>readonly number[]};
/** Built from the titles that have a poster, so nobody is asked to recognise a blank card. Only the one big connected part is kept. */
export function buildWeb(from:Iterable<number>=wmBank.keys()):HopWeb{
 const all=[...new Set(from)].filter(i=>wmBank[i]),by=new Map<string,number[]>();
 for(const id of all)for(const p of peopleOf(wmBank[id])){const list=by.get(p);if(list)list.push(id);else by.set(p,[id]);}
 for(const list of by.values())list.sort((a,b)=>wmBank[a].year-wmBank[b].year||a-b);
 const names=new Map(all.map(id=>[id,[...peopleOf(wmBank[id])].filter(p=>by.get(p)!.length>1)]));
 const near=new Map(all.map(id=>[id,[...new Set(names.get(id)!.flatMap(p=>by.get(p)!))].filter(x=>x!==id)]));
 let big:number[]=[];const seen=new Set<number>();
 for(const id of all){if(seen.has(id))continue;const part=[id];seen.add(id);for(const x of part)for(const y of near.get(x)!)if(!seen.has(y)){seen.add(y);part.push(y);}if(part.length>big.length)big=part;}
 const kept=new Set(big);
 return {ids:big.sort((a,b)=>a-b),has:id=>kept.has(id),namesOf:id=>names.get(id)??[],filmsOf:name=>by.get(name)??[],near:id=>near.get(id)??[]};
}
/** Hops from every movie to this one. */
export function hopsTo(web:HopWeb,goal:number):Map<number,number>{
 const d=new Map([[goal,0]]),q=[goal];
 for(const x of q)for(const y of web.near(x))if(!d.has(y)){d.set(y,d.get(x)!+1);q.push(y);}
 return d;
}
export const sharedBy=(web:HopWeb,a:number,b:number)=>web.namesOf(a).filter(p=>web.filmsOf(p).includes(b));
export type HopStep={id:number;/** Who carried you here. */via:string;/** Seconds on the clock when you landed. */at:number};
/** One shortest route. Where there are several it goes through the best connected movies, which are also the best known. */
export function shortestRoute(web:HopWeb,from:number,to:number):HopStep[]{
 const d=hopsTo(web,to),out:HopStep[]=[];if(!d.has(from))return out;
 for(let at=from;at!==to;){
  const next=web.near(at).filter(x=>d.get(x)===d.get(at)!-1).sort((a,b)=>web.near(b).length-web.near(a).length||a-b)[0];
  out.push({id:next,via:sharedBy(web,at,next)[0],at:0});at=next;
 }
 return out;
}

/* ---------- Dealing a route ---------- */
export const shLevels=[{value:'quick',label:'Quick hop',par:[2,2]},{value:'long',label:'Long haul',par:[3,4]},{value:'india',label:'Indian cinema',par:[2,3]},{value:'cross',label:'India to Hollywood',par:[3,5]}] as const;
export type HopLevel=typeof shLevels[number]['value'];
export type HopRoute={from:number;to:number;/** `me` is a route somebody picked by hand. */level:HopLevel|'me'};
/** Both ends are titles people know, with enough ways in and out that the route is never a guessing game. */
const doors=6;
export function dealRoute(web:HopWeb,level:HopLevel,seed:string,seen:readonly string[]=[]):HopRoute{
 const rng=seededRng(`hop:${level}:${seed}`),open=(pool:readonly number[])=>pool.filter(i=>web.has(i)&&web.near(i).length>=doors);
 const india=open(wmPools.indian),hits=open(wmPools.hits),[lo,hi]=shLevels.find(l=>l.value===level)!.par;
 const starts=level==='india'||level==='cross'?india:hits,goals=level==='india'?india:hits,block=new Set(seen);
 const pick=(list:readonly number[])=>list[Math.floor(rng()*list.length)];let spare:HopRoute|null=null;
 for(let i=0;i<60;i++){
  const to=pick(goals),d=hopsTo(web,to),fits=starts.filter(x=>d.get(x)!>=lo&&d.get(x)!<=hi);if(!fits.length)continue;
  const route:HopRoute={from:pick(fits),to,level};spare??=route;if(!block.has(routeKey(route)))return route;
 }
 return spare??{from:starts[0],to:goals.find(x=>x!==starts[0])!,level};
}
const code=(id:number)=>titleCode(wmBank[id].title);
export const routeKey=(r:Pick<HopRoute,'from'|'to'>)=>`${code(r.from)}-${code(r.to)}`;

/* ---------- Flying it ---------- */
export type HopRun={route:HopRoute;steps:HopStep[];/** How many movies the navigator was asked about, as positions along the route. */asked:number[];secs:number;calm:boolean;end:'there'|'quit'|null};
export const startHop=(route:HopRoute,calm=false):HopRun=>({route,steps:[],asked:[],secs:0,calm,end:null});
export const hereOf=(r:HopRun)=>r.steps.at(-1)?.id??r.route.from;
/** A hop the credits don't allow hands back the same run. */
export function hop(web:HopWeb,r:HopRun,via:string,id:number,secs=r.secs):HopRun{
 const here=hereOf(r);
 if(r.end||id===here||!web.namesOf(here).includes(via)||!web.filmsOf(via).includes(id))return r;
 const at=Math.max(r.secs,Math.floor(secs));
 return {...r,secs:at,steps:[...r.steps,{id,via,at}],end:id===r.route.to?'there':null};
}
export const ask=(r:HopRun):HopRun=>r.end||r.asked.includes(r.steps.length)?r:{...r,asked:[...r.asked,r.steps.length]};
/** The names that can take you one hop closer from here. There is always at least one. */
export const goodNames=(web:HopWeb,d:ReadonlyMap<number,number>,here:number)=>web.namesOf(here).filter(p=>web.filmsOf(p).some(x=>d.get(x)!<d.get(here)!));
export function hopPoints(r:HopRun,par:number):number{
 if(r.end==='quit')return 0;
 const flown=Math.max(shFloor,shTop-shCost*(Math.max(0,r.steps.length-par)+r.asked.length)),quick=r.calm?0:shSpeed*Math.max(0,1-r.secs/(par*shSecsPerHop));
 return flown+Math.round(flown*quick/5)*5;
}
/** For each hop: 1 closer, 0 no nearer, -1 further away. */
export function trendOf(d:ReadonlyMap<number,number>,r:Pick<HopRun,'route'|'steps'>):(-1|0|1)[]{
 let was=d.get(r.route.from)!;return r.steps.map(s=>{const now=d.get(s.id)!,by=Math.sign(was-now) as -1|0|1;was=now;return by;});
}
/** Where a run had got to when the clock said `secs`: hops made, and hops still to go. */
export function placeAt(d:ReadonlyMap<number,number>,r:Pick<HopRun,'route'|'steps'>,secs:number){
 const done=r.steps.filter(s=>s.at<=secs);return {hops:done.length,left:d.get(done.at(-1)?.id??r.route.from)!};
}

/* ---------- Links: the whole flight fits in one, so a friend can race it ---------- */
export const maxGhost=24,maxSecs=3599;
const packSteps=(r:HopRun)=>r.steps.map(s=>`${code(s.id)}_${Math.min(maxSecs,s.at).toString(36)}`).join('-');
const canRace=(r:HopRun|null|undefined):r is HopRun=>r?.end==='there'&&r.steps.length<=maxGhost;
/** `ghost` is the flight to race. One that gave up, or wandered for ages, is left out and only the route is sent. */
export function hopLink(route:HopRoute,ghost?:HopRun|null):string{
 const base=`${shUrl}${code(route.from)}.${code(route.to)}.${route.level}`;
 return canRace(ghost)?`${base}.${ghost.calm?'c':'t'}${ghost.asked.length}.${packSteps(ghost)}`:base;
}
const isLevel=(v:unknown):v is HopLevel=>shLevels.some(l=>l.value===v);
const byCode=new Map(wmBank.map((t,i)=>[titleCode(t.title),i]));
const find=(web:HopWeb,c:string|undefined)=>{const id=byCode.get(c??'');return id!==undefined&&web.has(id)?id:-1;};
/** Reads the value of `?hop=`. Null when the route does not exist. A ghost that could not have flown it is dropped, not trusted. */
export function parseHopLink(web:HopWeb,raw:string|null|undefined):{route:HopRoute;ghost:HopRun|null}|null{
 if(!raw||raw.length>500)return null;
 const [a,b,l,how,steps]=raw.split('.'),from=find(web,a),to=find(web,b);
 if(from<0||to<0||from===to||!(l==='me'||isLevel(l)))return null;
 const route:HopRoute={from,to,level:l},m=/^([ct])(\d{1,2})$/.exec(how??'');if(!m||!steps)return {route,ghost:null};
 const parts=steps.split('-');let run:HopRun=startHop(route,m[1]==='c');
 if(parts.length>maxGhost)return {route,ghost:null};
 for(const p of parts){
  const s=/^([a-z0-9]{2,12})_([a-z0-9]{1,3})$/.exec(p),id=find(web,s?.[1]),at=parseInt(s?.[2]??'',36);
  const next=id<0||!(at>=run.secs&&at<=maxSecs)?run:hop(web,run,sharedBy(web,hereOf(run),id)[0]??'',id,at);
  if(next===run)return {route,ghost:null};run=next;
 }
 return {route,ghost:run.end==='there'?{...run,asked:Array.from({length:Math.min(Number(m[2]),run.steps.length)},(_,i)=>i)}:null};
}

/* ---------- What this device remembers ---------- */
/** `open` is a flight somebody walked away from: the link value, the names used, and the rest of the run. */
type HopOpen={link:string;ghost:string;steps:[string,string,number][];asked:number[];secs:number;calm:boolean};
export type HopSave={level:HopLevel;calm:boolean;bests:Partial<Record<HopLevel,number>>;seen:string[];flown:number;open:HopOpen|null};
const whole=(v:unknown,max:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(max,Math.floor(v))):0;
export function parseHopSave(raw:string|null|undefined):HopSave{
 const blank:HopSave={level:'quick',calm:false,bests:{},seen:[],flown:0,open:null};
 try{
  const d=JSON.parse(raw||'{}')??{},o=d.open;
  return {level:isLevel(d.level)?d.level:'quick',calm:d.calm===true,flown:whole(d.flown,99999),
   bests:Object.fromEntries(shLevels.flatMap(l=>{const n=whole(d.bests?.[l.value],shTop*(1+shSpeed));return n?[[l.value,n]]:[];})),
   seen:(Array.isArray(d.seen)?d.seen:[]).filter((x:unknown)=>typeof x==='string').slice(0,60),
   open:o&&typeof o.link==='string'&&Array.isArray(o.steps)&&o.steps.length?{link:o.link,ghost:typeof o.ghost==='string'?o.ghost:'',steps:o.steps,asked:Array.isArray(o.asked)?o.asked:[],secs:whole(o.secs,maxSecs),calm:o.calm===true}:null};
 }catch{return blank;}
}
const valueOf=(link:string)=>link.slice(shUrl.length);
export const packOpen=(r:HopRun,ghost:HopRun|null):HopOpen=>({link:valueOf(hopLink(r.route)),ghost:ghost?valueOf(hopLink(ghost.route,ghost)):'',steps:r.steps.map(s=>[code(s.id),s.via,s.at]),asked:r.asked,secs:r.secs,calm:r.calm});
/** Null when any part of the flight no longer adds up. */
export function unpackOpen(web:HopWeb,o:HopOpen|null):{run:HopRun;ghost:HopRun|null}|null{
 const link=o&&parseHopLink(web,o.link);if(!o||!link)return null;
 let run=startHop(link.route,o.calm);
 for(const s of o.steps){if(!Array.isArray(s))return null;const next=hop(web,run,String(s[1]),find(web,String(s[0])),whole(s[2],maxSecs));if(next===run)return null;run=next;}
 const asked=[...new Set(o.asked.filter(n=>Number.isInteger(n)&&n>=0&&n<=run.steps.length))];
 return run.end?null:{run:{...run,asked,secs:Math.max(run.secs,o.secs)},ghost:parseHopLink(web,o.ghost)?.ghost??null};
}
/** Closes a flight. Only the first go at a dealt route can set a best: the second time you know the way, and a hand-picked one can be two sequels. */
export function finishHop(save:HopSave,r:HopRun,par:number):{save:HopSave;isBest:boolean}{
 const points=hopPoints(r,par),l=r.route.level,key=routeKey(r.route),isBest=l!=='me'&&!save.seen.includes(key)&&points>(save.bests[l]??0);
 return {isBest,save:{...save,open:null,flown:save.flown+(r.end==='there'?1:0),bests:isBest?{...save.bests,[l]:points}:save.bests,seen:[key,...save.seen.filter(k=>k!==key)].slice(0,60)}};
}

/* ---------- Sharing ---------- */
export const clockText=(secs:number)=>`${Math.floor(secs/60)}:${String(Math.floor(secs)%60).padStart(2,'0')}`;
const plural=(n:number,one:string)=>`${n} ${one}${n===1?'':'s'}`;
/** The two ends are the puzzle, so they are named. What lies between never is. */
export function hopShareText(web:HopWeb,r:HopRun):string{
 const d=hopsTo(web,r.route.to),marks=trendOf(d,r).map(t=>t>0?'🟢':t<0?'🔴':'🟡').join(''),title=(id:number)=>wmBank[id].title;
 const there=r.end==='there';
 return `Three Clues · Star Hop\n${title(r.route.from)} → ${title(r.route.to)}\n${there?`Got there in ${plural(r.steps.length,'hop')}${r.calm?'':`, ${clockText(r.secs)}`}`:'I got lost in space'}\n${marks?`🎬${marks}${there?'🏁':'🛑'}\n`:''}${canRace(r)?'Race my flight:':there?'Same route, your turn:':'Can you find a way?'}\n${hopLink(r.route,r)}`;
}
export const hopDareText=(r:HopRoute)=>`Get from ${wmBank[r.from].title} to ${wmBank[r.to].title}, using only the stars they share 🚀\n${hopLink(r)}`;
export function hopCardData(web:HopWeb,r:HopRun,isBest:boolean):ShareCardData{
 const d=hopsTo(web,r.route.to),par=d.get(r.route.from)!,there=r.end==='there',trend=trendOf(d,r);
 return {kind:'hop',mode:'STAR HOP',subtitle:r.route.level==='me'?'A hand-picked route':shLevels.find(l=>l.value===r.route.level)!.label,score:hopPoints(r,par),scoreLabel:'POINTS',
  cells:trend.length?trend.map(t=>t>0?'hi':t<0?'miss':'mid'):['miss'],
  stats:[{label:'HOPS',value:String(r.steps.length)},{label:'SHORTEST',value:String(par)},...(r.calm?[]:[{label:'TIME',value:clockText(r.secs)}])],
  badge:isBest?'NEW BEST':undefined,gridTitle:'HOP BY HOP',legend:[['hi','CLOSER'],['mid','SIDEWAYS'],['miss','FURTHER']],tagline:there&&trend.length===par?'You can’t fly it shorter.':'Find a shorter way?'};
}
