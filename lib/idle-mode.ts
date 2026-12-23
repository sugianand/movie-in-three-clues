// Idle "attract mode" on the home screen. Pure rules only (no DOM, no clock): when it may start,
// which film the spotlight asks about, and what each clue is worth.
import {buildPosterIndex,normalizePosterTitle,posterSlugFor,type PosterSources} from './poster-peek.ts';
import type {Movie} from './movie-bank.ts';

export const idleAfterMs=60_000;
/** Test-only: a shorter wait, in ms, read from localStorage. Anything odd falls back to the real minute. */
export const idleDelayKey='three-clues-idle-ms';
export function idleDelay(stored:string|null|undefined):number{
 const n=Number(stored);
 return stored&&Number.isFinite(n)&&n>=500&&n<=idleAfterMs?n:idleAfterMs;
}

/** What the page looks like when the timer runs out. */
export type IdleSurroundings={
 /** The home screen is showing: not a room, not a game, not a mode. */
 home:boolean;
 /** Any dialog, menu, sheet or screen transition is up. */
 overlay:boolean;
 /** A field has the cursor. */
 typing:boolean;
 /** The tab is in the background. */
 hidden:boolean;
 /** A game on the home page itself (Quick Five) is under way. */
 playing:boolean;
};
export const canIdle=(s:IdleSurroundings)=>s.home&&!s.overlay&&!s.typing&&!s.hidden&&!s.playing;
/** How much longer to wait; 0 means the wait is over. */
export const idleWaitLeft=(now:number,lastInput:number,delay:number)=>Math.max(0,delay-Math.max(0,now-lastInput));

export type Point={x:number;y:number};
/** Browsers fire pointer moves when things slide under a still cursor, and a desk bump nudges a mouse. Neither is a person. */
export const realMove=(from:Point|null,to:Point)=>!!from&&Math.hypot(to.x-from.x,to.y-from.y)>=3;

/* ---------- Spotlight ---------- */
export type Spotlight={id:number;slug:string;title:string;year:number};

/**
 * Films the spotlight may ask about: in the bank with three clues, with a poster on the home wall,
 * and matched one to one. A title shared by two films (a remake) or two posters is left out, so the
 * poster and the clues can never belong to different films.
 */
export function buildSpotlightPool(bank:readonly Movie[],sources:PosterSources,wall:readonly string[]):Spotlight[]{
 const index=buildPosterIndex(sources),onWall=new Set(wall),films=new Map<string,number>();
 for(const m of bank)if(m.region!=='tv'){const key=normalizePosterTitle(m.title);films.set(key,(films.get(key)??0)+1);}
 const out:Spotlight[]=[];
 bank.forEach((m,id)=>{
  if(m.region==='tv'||m.clues.length!==3)return;
  const key=normalizePosterTitle(m.title);
  if(!key||films.get(key)!==1)return;
  if(index.byTitle.get(key)?.filter(slug=>index.sources[slug].kind==='movie').length!==1)return;
  const slug=posterSlugFor(index,m);
  if(!slug||!onWall.has(slug)||index.sources[slug].kind!=='movie'||normalizePosterTitle(index.sources[slug].title)!==key)return;
  const year=/-(\d{4})$/.exec(slug)?.[1];
  if(year&&year!==String(m.year))return;
  out.push({id,slug,title:m.title,year:m.year});
 });
 return out;
}

/**
 * A film not asked recently and, when possible, not already printed on a visible wall poster
 * (those posters carry their titles, so picking one would give the answer away).
 */
export function pickSpotlight(pool:readonly Spotlight[],{recent=[],onScreen=[]}:{recent?:readonly number[];onScreen?:readonly string[]}={},random:()=>number=Math.random):Spotlight|null{
 const showing=new Set(onScreen),seen=new Set(recent);
 const unseen=pool.filter(s=>!showing.has(s.slug));
 const fresh=unseen.filter(s=>!seen.has(s.id));
 const from=fresh.length?fresh:unseen.length?unseen:pool;
 return from[Math.floor(random()*from.length)]??null;
}

/** 300, 200, 100: the same ladder as the game. */
export const cluePoints=[300,200,100] as const;
