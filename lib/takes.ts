// Hot Takes: a knockout of movie posters with no right answers, and a link that asks a friend to call every one of your picks.
// Pure rules only (no DOM, no clock). Nothing here ranks a movie: the only opinions are the player's.
import {shuffle} from './pools.ts';
import {sameFranchise} from './redstring.ts';
import {seededRng} from './rewind.ts';
import {titleCode} from './tic-tac-show.ts';
import {wmBank,wmPools} from './warmer.ts';

export const tkStorageKey='three-clues-takes-v1';
export const tkUrl='https://movie-in-three-clues.vercel.app/?take=';
export const tkSizes=[8,16,32] as const;
export type TkSize=typeof tkSizes[number];
export const tkPools=[{value:'hits',label:'Big hits'},{value:'indian',label:'Indian hits'},{value:'mix',label:'Half and half'},{value:'new',label:'2015 and later'},{value:'old',label:'Before 2000'}] as const;
export type TkPool=typeof tkPools[number]['value'];
/** Seconds to pick with Gut call on. After that a coin does it. */
export const tkGutSecs=4;

/* ---------- The line-up ---------- */
const code=(id:number)=>titleCode(wmBank[id].title);
const byCode=new Map(wmBank.map((t,i)=>[titleCode(t.title),i]));
/** Two films with one title share a code. Only the one the code leads back to can play. */
const linkable=(id:number)=>byCode.get(code(id))===id;
type Pictured=(id:number)=>boolean;
const all:Pictured=()=>true;
function poolIds(pool:TkPool,pictured:Pictured):number[]{
 const from=pool==='indian'?wmPools.indian:pool==='mix'?[...wmPools.hits,...wmPools.indian]:pool==='new'?wmPools.hits.filter(i=>wmBank[i].year>=2015):pool==='old'?wmPools.hits.filter(i=>wmBank[i].year<2000):wmPools.hits;
 return [...new Set(from)].filter(i=>linkable(i)&&pictured(i));
}
/** Two parts of one series would split their own vote, so a line-up only ever holds one. */
const clash=(line:readonly number[],id:number)=>line.some(x=>x===id||sameFranchise(wmBank[x].title,wmBank[id].title));
/** `hits` opens with the titles people know best, so most of a line-up comes from those. */
const known=new Set(wmPools.hits.slice(0,wmPools.hits.length-300));
function fill(line:number[],from:readonly number[],size:number){for(const id of from){if(line.length>=size)break;if(!clash(line,id))line.push(id);}return line;}
export function dealTakes(pool:TkPool,size:TkSize,seed:string,pictured:Pictured=all):number[]{
 const rng=seededRng(`take:${pool}:${size}:${seed}`),ids=shuffle(poolIds(pool,pictured),rng);
 const best=(list:readonly number[],n:number)=>{const top=list.filter(i=>known.has(i)),rest=list.filter(i=>!known.has(i)),line=fill([],top,Math.round(n*.75));return fill(line,[...rest,...top],n);};
 if(pool!=='mix')return pool==='hits'?shuffle(best(ids,size),rng):fill([],ids,size);
 const india=(i:number)=>wmBank[i].region==='indian',line=best(ids.filter(i=>!india(i)),size/2);
 return shuffle(fill(line,ids.filter(india),size),rng);
}
/** Somebody has never seen this one: the same seat, a different movie. `gone` keeps swapped-out titles from coming straight back. */
export function swapTake(line:readonly number[],at:number,pool:TkPool,seed:string,gone:readonly number[]=[],pictured:Pictured=all):number[]{
 const rest=line.filter((_,i)=>i!==at),india=wmBank[line[at]].region==='indian';
 const next=shuffle(poolIds(pool,pictured),seededRng(`swap:${seed}`)).find(id=>id!==line[at]&&!gone.includes(id)&&(pool!=='mix'||(wmBank[id].region==='indian')===india)&&!clash(rest,id));
 return next===undefined?[...line]:line.map((x,i)=>i===at?next:x);
}

/* ---------- The bracket ---------- */
/** One flag per match, in playing order: true when the right-hand movie went through. */
export type Picks=readonly boolean[];
export type TkMatch={round:number;/** Place within its round, from 0. */nth:number;of:number;a:number;b:number};
export const matchesIn=(size:number)=>size-1;
export const roundsIn=(size:number)=>Math.log2(size);
/** Everyone still in at the start of each round, as far as the picks go. Round `roundsIn` holds the winner. */
export function fieldOf(line:readonly number[],picks:Picks):number[][]{
 const out=[[...line]];let at=0;
 for(let now=out[0];now.length>1;){
  const next:number[]=[];
  for(let i=0;i<now.length&&at<picks.length;i+=2)next.push(picks[at++]?now[i+1]:now[i]);
  if(!next.length)break;out.push(next);if(next.length<now.length/2)break;now=next;
 }
 return out;
}
/** The match at this place in the order. Null when the picks don't reach that far, or it is all over. */
export function matchAt(line:readonly number[],picks:Picks,n=picks.length):TkMatch|null{
 if(n>=matchesIn(line.length)||n<0)return null;
 let round=0,first=0,pairs=line.length/2;while(n>=first+pairs){first+=pairs;pairs/=2;round++;}
 const row=fieldOf(line,picks)[round],nth=n-first,a=row?.[nth*2],b=row?.[nth*2+1];
 return a===undefined||b===undefined?null:{round,nth,of:pairs,a,b};
}
export const winnerOf=(line:readonly number[],picks:Picks):number|null=>picks.length>=matchesIn(line.length)?fieldOf(line,picks).at(-1)![0]:null;
export const roundName=(left:number)=>left===2?'The final':left===4?'Semi-finals':left===8?'Quarter-finals':`Round of ${left}`;
/** Who the winner knocked out, first round first. */
export function pathOf(line:readonly number[],picks:Picks,id:number):number[]{
 const out:number[]=[];
 for(let n=0;n<picks.length;n++){const m=matchAt(line,picks,n)!;if((picks[n]?m.b:m.a)===id)out.push(picks[n]?m.a:m.b);}
 return out;
}
/** How many picks went to the newer movie, out of the ones where the years differ. */
export function newerPicks(line:readonly number[],picks:Picks){
 let newer=0,of=0;
 picks.forEach((right,n)=>{const m=matchAt(line,picks,n)!,by=wmBank[m.b].year-wmBank[m.a].year;if(by){of++;if(right===by>0)newer++;}});
 return {newer,of};
}

/* ---------- Where every poster sits in the drawn bracket ---------- */
export type TkNode={id:number;round:number;/** Place within the round. */i:number;side:-1|0|1;/** Middle of the poster, 0 to 1 down the bracket. */y:number;out:boolean};
/** Two halves that meet in the middle. The winner is the node with side 0. */
export function nodesOf(line:readonly number[],picks:Picks):TkNode[]{
 const rows=fieldOf(line,picks),last=roundsIn(line.length),nodes:TkNode[]=[];
 rows.forEach((row,round)=>row.forEach((id,i)=>{
  if(round===last){nodes.push({id,round,i,side:0,y:.5,out:false});return;}
  const half=line.length/2**round/2,right=i>=half,next=rows[round+1]?.[i>>1];
  nodes.push({id,round,i,side:right?1:-1,y:((right?i-half:i)+.5)/half,out:next!==undefined&&next!==id});
 }));
 return nodes;
}

/* ---------- Calling a friend's picks ---------- */
/** Every round is worth the same in total, so a match counts double in the next one. Naming the winner up front is worth one more round. */
export const matchPoints=(size:number,round:number)=>10*2**round*(16/size);
export const crownPoints=80;
export const topPoints=(size:number)=>roundsIn(size)*80+crownPoints;
export type TkGuess={crown:number;calls:Picks};
export const callRight=(truth:Picks,calls:Picks)=>calls.map((c,i)=>c===truth[i]);
export function guessScore(line:readonly number[],truth:Picks,g:TkGuess){
 const right=callRight(truth,g.calls),crown=g.crown===winnerOf(line,truth);
 const points=right.reduce((n,ok,i)=>n+(ok?matchPoints(line.length,matchAt(line,truth,i)!.round):0),crown?crownPoints:0);
 return {points,hits:right.filter(Boolean).length,crown,percent:Math.round(points/topPoints(line.length)*100)};
}
/** A coin gets about half, so the bands start above that. */
export const tkBands=[{from:0,name:'Have you two met?'},{from:38,name:'Coin flip energy.'},{from:55,name:'You pay attention.'},{from:72,name:'Certified bestie.'},{from:90,name:'Same brain.'}] as const;
export const bandFor=(percent:number)=>[...tkBands].reverse().find(b=>percent>=b.from)!.name;
/** The round when a movie went out, or null while it is still in. */
export function outIn(line:readonly number[],picks:Picks,id:number):number|null{
 for(let n=0;n<picks.length;n++){const m=matchAt(line,picks,n)!;if((picks[n]?m.a:m.b)===id)return m.round;}
 return null;
}
/** Two brackets over the same line-up. Only first-round matches are sure to be the same pair, so that is what gets compared. */
export function agreeOn(line:readonly number[],a:Picks,b:Picks){
 const of=line.length/2;return {same:a.slice(0,of).filter((x,i)=>x===b[i]).length,of,crown:winnerOf(line,a)===winnerOf(line,b)};
}

/* ---------- Links ---------- */
export const tkNameMax=14;
export const cleanName=(raw:unknown)=>typeof raw==='string'?[...raw.replace(/[^\p{L}\p{M}\p{N} '’-]/gu,'').replace(/\s+/g,' ').trim()].slice(0,tkNameMax).join('').trim():'';
export type Take={line:number[];picks:boolean[];name:string};
const codesOf=(line:readonly number[])=>line.map(code).join('');
/** The picks are stirred with the line-up, so two links can't be read against each other by eye. It keeps honest friends honest, no more. */
const stir=(codes:string,n:number)=>{const rng=seededRng(`stir:${codes}`);return Array.from({length:n},()=>rng()<.5);};
export function packTake(t:Take):string{
 const codes=codesOf(t.line),mix=stir(codes,t.picks.length),n=t.picks.reduce((v,p,i)=>v*2+(p!==mix[i]?1:0),0),name=cleanName(t.name);
 return `${codes}.${n.toString(36)}${name?`.${encodeURIComponent(name)}`:''}`;
}
export const takeLink=(t:Take)=>`${tkUrl}${packTake(t)}`;
function parseLine(codes:string):number[]|null{
 if(!/^[a-z0-9]+$/.test(codes)||!tkSizes.some(s=>s*4===codes.length))return null;
 const line=codes.match(/.{4}/g)!.map(c=>byCode.get(c)??-1);
 return line.includes(-1)||new Set(line).size!==line.length?null:line;
}
/** Reads the value of `?take=`, already decoded by URLSearchParams. Null for anything that is not a whole bracket. */
export function parseTake(raw:string|null|undefined):Take|null{
 if(!raw||raw.length>400)return null;
 const [codes,bits,name]=raw.split('.'),line=parseLine(codes);if(!line||!/^[a-z0-9]{1,7}$/.test(bits??''))return null;
 const count=matchesIn(line.length);let n=parseInt(bits,36);if(n>=2**count)return null;
 const mix=stir(codes,count),picks:boolean[]=Array(count);
 for(let i=count-1;i>=0;i--){picks[i]=(n%2===1)!==mix[i];n=Math.floor(n/2);}
 let who='';try{who=decodeURIComponent(name??'');}catch{who=name??'';}
 return {line,picks,name:cleanName(who)};
}
/** Short id for the progress log. */
export const takeKey=(line:readonly number[])=>titleCode(codesOf(line));

/* ---------- What this device remembers ---------- */
export type TkOpen={line:number[];picks:boolean[]};
export type TkSave={pool:TkPool;size:TkSize;gut:boolean;name:string;open:TkOpen|null;last:Take|null};
export function parseTkSave(raw:string|null|undefined):TkSave{
 const blank:TkSave={pool:'hits',size:16,gut:false,name:'',open:null,last:null};
 try{
  const d=JSON.parse(raw||'{}')??{},line=typeof d.open?.line==='string'?parseLine(d.open.line):null,bits=String(d.open?.picks??'');
  return {pool:tkPools.some(p=>p.value===d.pool)?d.pool:'hits',size:tkSizes.includes(d.size)?d.size:16,gut:d.gut===true,name:cleanName(d.name),
   open:line&&/^[01]+$/.test(bits)&&bits.length<matchesIn(line.length)?{line,picks:[...bits].map(b=>b==='1')}:null,last:parseTake(d.last)};
 }catch{return blank;}
}
export const writeTkSave=(s:TkSave)=>JSON.stringify({...s,open:s.open&&{line:codesOf(s.open.line),picks:s.open.picks.map(p=>p?1:0).join('')},last:s.last&&packTake(s.last)});

/* ---------- Sharing. The link asks for a guess, so no text ever names the winner. ---------- */
export const tkDareText=(t:Take)=>`${t.line.length} movies. I picked one winner 👑\nThink you know me? Call my picks:\n${takeLink(t)}`;
export function tkVerdictText(line:readonly number[],truth:Picks,g:TkGuess,name:string):string{
 const s=guessScore(line,truth,g),right=callRight(truth,g.calls),rows:string[]=[];
 for(let at=0,pairs=line.length/2;pairs>=1;at+=pairs,pairs/=2)rows.push(right.slice(at,at+pairs).map(ok=>ok?'🟩':'⬛').join(''));
 return `Three Clues · Hot Takes\nI know ${cleanName(name)||'you'} ${s.percent}%\n${rows.join('\n')}${s.crown?'\n👑 Called the winner':''}`;
}
