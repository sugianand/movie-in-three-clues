// How hard a title is likely to be to guess, from what the repo already knows about it. This is about the
// title itself; the match "difficulty" setting in game-settings.ts only changes the clue timer.
import famous from '../data/famous-credits.json' with {type:'json'};
import popular from '../data/popular-american.json' with {type:'json'};
import tvShows from '../data/tv-shows.json' with {type:'json'};
import type {Movie} from './movie-bank.ts';

export type TitleDifficultyLevel='easy'|'medium'|'hard';
export type TitleDifficulty={score:number;level:TitleDifficultyLevel;reasons:string[]};

const key=(title:string,year:number)=>`${title}|${year}`;
/** The hand-picked films (with their blockbuster additions) and every TV show in the bank. */
const headline=new Set([...famous,...tvShows].map(t=>key(t.title,t.year)));
const widelySeen=new Set<string>(popular);
const listing=/^This \d{4} /;
const placeWords=new Set('American English Indian British Mughal Rajput Christmas Earth Muslim Sikh'.split(' '));

/** True when the first clue drops a proper name, which makes the 300-point guess easier. */
const namesSomething=(clue:string)=>[...clue.matchAll(/(?<=[\p{Ll},;] )\p{Lu}\p{Ll}{2,}/gu)].some(m=>!placeWords.has(m[0]));

/** 0 (a giveaway) to 100 (deep cut), with the signals that moved it. */
export function titleDifficulty(movie:Pick<Movie,'title'|'year'|'region'|'clues'>):TitleDifficulty{
 let score=50;const reasons:string[]=[];
 const add=(points:number,reason:string)=>{score+=points;reasons.push(reason);};
 const picked=headline.has(key(movie.title,movie.year)),seen=movie.region==='hollywood'&&widelySeen.has(movie.title);
 if(picked&&seen)add(-20,'household name');
 else if(picked||seen)add(-10,'well known');
 else add(25,'deeper cut');
 if(movie.year<1980)add(20,'released before 1980');
 else if(movie.year<2000)add(10,'released before 2000');
 else if(movie.year>=2015)add(-5,'recent release');
 const first=movie.clues[0]??'';
 if(listing.test(first))add(15,'first clue is a cast list');
 else if(namesSomething(first))add(-10,'first clue drops a name');
 score=Math.max(0,Math.min(100,score));
 return {score,level:score<40?'easy':score<60?'medium':'hard',reasons};
}
