export type TitleEntry = {title:string;year:number;aliases:string[]};
export function normalizeTitle(value:string){
 return value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]/g,'');
}
const words=(value:string)=>value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').split(/[^a-z0-9]+/).filter(Boolean);
/** Edit distance, stopping early once it passes `limit`. */
function within(a:string,b:string,limit:number){
 if(Math.abs(a.length-b.length)>limit)return false;
 let row=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){const next=[i];let best=i;for(let j=1;j<=b.length;j++){next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));best=Math.min(best,next[j]);}if(best>limit)return false;row=next;}
 return row[b.length]<=limit;
}
/**
 * How well one title (or alias) fits what was typed, lower is better, or -1 for no fit:
 * 0 exact, 1 starts with it ("the" optional), 2 a later word starts with it, 3 anywhere inside, 4 a small typo in the start.
 */
function fit(name:string,key:string){
 const whole=normalizeTitle(name),bare=whole.replace(/^the(?=.)/,'');
 if(whole===key||bare===key)return 0;
 if(whole.startsWith(key)||bare.startsWith(key))return 1;
 const list=words(name);
 for(let i=1;i<list.length;i++)if(list.slice(i).join('').startsWith(key))return 2;
 if(whole.includes(key))return 3;
 if(key.length>=4){const limit=key.length>=8?2:1;for(const base of [whole,bare])for(const size of [key.length-1,key.length,key.length+1])if(size>0&&size<=base.length&&within(key,base.slice(0,size),limit))return 4;}
 return -1;
}
// Search the entire catalog. No room, collection, clue or answer enters this function.
export function findTitles(catalog:TitleEntry[],query:string):TitleEntry[]{
 // "Titanic 1997" or "Titanic (1997)" narrows to that year when one matches.
 const dated=/^(.*?)[\s(]*((?:19|20)\d{2})\)?\s*$/.exec(query),year=dated&&normalizeTitle(dated[1]).length>=2?Number(dated[2]):null;
 const key=normalizeTitle(year?dated![1]:query);
 if(key.length<2)return [];
 const rows=catalog.flatMap(entry=>{
  const scores=[entry.title,...entry.aliases].map(name=>fit(name,key)).filter(score=>score>=0);
  return scores.length?[{entry,score:Math.min(...scores)}]:[];
 });
 const sameYear=year?rows.filter(row=>row.entry.year===year):[];
 return (sameYear.length?sameYear:rows)
  .sort((a,b)=>a.score-b.score||a.entry.title.length-b.entry.title.length||a.entry.title.localeCompare(b.entry.title)||a.entry.year-b.entry.year)
  .slice(0,6).map(row=>row.entry);
}
