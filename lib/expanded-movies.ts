import records from '../data/movie-expansion.json' with {type:'json'};
import type {Movie} from './movie-bank.ts';

// Facts are a checked-in snapshot; no player needs an API key or third-party request.
// Original clue phrasing uses credits and metadata, never copied plot summaries.

/** The last-clue title mask: the first letter of each word (two for long words), numbers in full. */
export function titleHint(title:string){
 const mask=title.replace(/[\p{L}\p{M}\p{N}]+/gu,word=>{
  if(/^\d+$/.test(word))return word;
  const letters=[...word],shown=letters.length>=6?2:1;
  return letters.slice(0,shown).join('')+'_'.repeat(letters.length-shown);
 });
 // "300", "50/50" or "R.I.P.D." would otherwise be handed over whole: show only the very first character.
 if(mask.includes('_'))return mask;
 let first=true;
 return title.replace(/[\p{L}\p{N}]/gu,c=>{if(!first)return '_';first=false;return c;});
}
const words=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[’']s\b/g,'').match(/[a-z0-9]+/g)??[];
const filler=new Set(['the','and','for','man','men','one','two','three','part','movie','story','into','all','you','girl','boy','day','night','life','love']);
/** True when the text would hand over the title or one of its telling words. */
function givesAway(title:string,text:string){
 const said=words(text),name=words(title);
 if(` ${said.join(' ')} `.includes(` ${name.join(' ')} `))return true;
 return name.some(w=>w.length>=3&&!filler.has(w)&&said.some(s=>s===w||s===`${w}s`||w===`${s}s`));
}
/** A credited character name without any part that names the film ("Steve Rogers / Captain America"). */
function safeCharacter(title:string,character:string){
 const voice=/\s*\(voice\)/.test(character)?' (voice)':'';
 const names=character.replace(/\s*\(voice\)/g,'').split(/\s*\/\s*/).filter(name=>name&&!givesAway(title,name));
 return names.length?names.join(' / ').replace(/^The /,'the ')+voice:'';
}
function directedBy(director:string){
 const names=director.split(', ');
 if(names.length>3)return `${names[0]} and ${names.length-1} others`;
 return names.length>1?`${names.slice(0,-1).join(', ')} and ${names.at(-1)}`:director;
}
const sentence=(text:string)=>text.endsWith('.')?text:`${text}.`;

/** Three clues from credits: lesser-billed names first, then the director, then the lead and a title hint. */
function generatedClues(row:(typeof records)[number]):string[]{
 // An actor who shares a word with the title ("Annabelle Wallis") is left out rather than named.
 const cast=row.cast.filter(name=>!givesAway(row.title,name));
 const character=row.character&&cast[0]===row.cast[0]?safeCharacter(row.title,row.character.replace(/\s+/g,' ')):'';
 // Without a character, clue 3 names two actors and clue 2 moves on to the third.
 const lead=row.character?cast.slice(0,1):cast.slice(0,2);
 const featured=cast[lead.length];
 const supporting=cast.slice(2,4).filter(name=>name!==featured);
 return [
  row.plot || `This ${row.year} ${row.genre.replace(/\s*\/\s*/g,' and ')} film includes ${sentence(`${supporting.join(' and ')} in its cast`)}`,
  `Released in ${row.year}, directed by ${directedBy(row.director)}, and ${sentence(`featuring ${featured}`)}`,
  `${character?sentence(`${cast[0]} plays ${character}`):sentence(`The cast includes ${lead.join(' and ')}`)} Title hint: ${titleHint(row.title)}`,
 ];
}

export const expandedMovies:Movie[]=records.map(row=>({
 title:row.title,year:row.year,region:row.region as Movie['region'],language:row.language,aliases:row.aliases,
 // A few rows carry hand-written clues (data/movie-expansion.json "clues"); the rest use generated ones.
 clues:('clues' in row&&Array.isArray(row.clues))?[...row.clues as string[]]:generatedClues(row),
}));
