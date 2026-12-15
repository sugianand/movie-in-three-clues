// Poster Peek: maps a game title to its poster in public/posters (metadata in sources.json) and
// holds the pure rules for how much of the poster is hidden at each clue, plus the score bonus.
import type {Movie} from './movie-bank.ts';

export type PosterSource={title:string;source?:string;kind:'movie'|'tv'|string};
export type PosterSources=Record<string,PosterSource>;
export type PosterIndex={byTitle:Map<string,string[]>;sources:PosterSources};

export const posterSourcesUrl='/posters/sources.json';
export const posterUrl=(slug:string)=>`/posters/${slug}.webp`;
export const peekMinTitles=10;

/** Same idea as the answer matcher: case, accents, punctuation and a leading "the" never matter. "&" reads as "and". */
export function normalizePosterTitle(title:string){
 return title.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/&/g,'and').replace(/[^a-z0-9]/g,'').replace(/^the(?=.)/,'');
}
export function buildPosterIndex(sources:PosterSources):PosterIndex{
 const byTitle=new Map<string,string[]>();
 for(const [slug,s] of Object.entries(sources||{})){
  if(!s||typeof s.title!=='string')continue;
  const key=normalizePosterTitle(s.title);if(!key)continue;
  const list=byTitle.get(key);if(list)list.push(slug);else byTitle.set(key,[slug]);
 }
 return {byTitle,sources};
}
const yearSuffix=(slug:string)=>/-(\d{4})$/.exec(slug)?.[1];
/** The poster slug for a bank entry, or undefined. Duplicates are ranked: kind (tv vs movie), exact title, year suffix in the slug, then slugs with no year. */
export function posterSlugFor(index:PosterIndex,movie:Pick<Movie,'title'|'year'|'region'>):string|undefined{
 const list=index.byTitle.get(normalizePosterTitle(movie.title));
 if(!list?.length)return undefined;
 if(list.length===1){
  const only=list[0],kind=index.sources[only]?.kind;
  // A lone poster of the wrong kind is a different work that happens to share a name.
  return (kind==='tv')===(movie.region==='tv')||kind===undefined?only:undefined;
 }
 let best:string|undefined,bestScore=-1;
 for(const slug of list){
  const s=index.sources[slug];
  let score=0;
  if((s.kind==='tv')===(movie.region==='tv'))score+=8;else score-=8;
  if(s.title===movie.title)score+=4;
  const y=yearSuffix(slug);
  if(y)score+=y===String(movie.year)?2:-2;else score+=1;
  if(score>bestScore){best=slug;bestScore=score;}
 }
 return bestScore>0?best:undefined;
}
/** Map every bank index that has a poster to its slug. */
export function posterMap(index:PosterIndex,bank:readonly Pick<Movie,'title'|'year'|'region'>[],ids:Iterable<number>):Map<number,string>{
 const out=new Map<number,string>();
 for(const i of ids){const m=bank[i];if(!m)continue;const slug=posterSlugFor(index,m);if(slug)out.set(i,slug);}
 return out;
}

/** How hidden the poster is. stage 0..2 = clue 1..3, 'reveal' = the answer screen. */
export type PeekLevel={stage:0|1|2|'reveal';blurPx:number;pixelCols:number;pixelOpacity:number;saturate:number;brightness:number;showMark:boolean};
export const peekLevels:readonly PeekLevel[]=[
 {stage:0,blurPx:28,pixelCols:7,pixelOpacity:1,saturate:.45,brightness:.85,showMark:true},
 {stage:1,blurPx:15,pixelCols:14,pixelOpacity:1,saturate:.75,brightness:.92,showMark:false},
 {stage:2,blurPx:8,pixelCols:26,pixelOpacity:.6,saturate:.95,brightness:1,showMark:false},
];
export const peekRevealLevel:PeekLevel={stage:'reveal',blurPx:0,pixelCols:26,pixelOpacity:0,saturate:1,brightness:1,showMark:false};
export function peekLevelFor(stage:number,revealed:boolean):PeekLevel{
 if(revealed)return peekRevealLevel;
 return peekLevels[Math.max(0,Math.min(2,Math.floor(stage)||0))];
}

/** Bonus points for a solved Poster Peek round: bigger the earlier the poster gives way. Zero for a miss. */
export const peekBonusPoints=[50,30,15] as const;
export function peekBonus(solvedOn:number):number{
 return Number.isInteger(solvedOn)&&solvedOn>=1&&solvedOn<=3?peekBonusPoints[solvedOn-1]:0;
}
