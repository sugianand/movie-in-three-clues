// Tic Tac Show: noughts and crosses on a grid of stars and rules. Name a title that fits both sides of a square to take it.
// Pure rules only (no DOM, no clock). A seed always draws the same board, and a whole game fits in a link.
import {cleanName,type Side} from './faceoff.ts';
import {shuffle} from './practice.ts';
import {directorsOf,peopleOf,rsBank,sameFranchise,type RsTitle} from './redstring.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';
import {sameTitle,titleKey} from './title-match.ts';

export type {Side};
export const ttBank=rsBank;
export const ttStorageKey='three-clues-tic-v1';
export const ttUrl='https://movie-in-three-clues.vercel.app/?tic=';
export const ttTurnMs=30000,ttChoices=4,ttSteals=1;
/** A board where nobody can get anything right still has to end. */
export const ttMaxTurns=24,ttLastCall=4;

/* ---------- The board ---------- */
export type TtAxis={kind:'star'|'director'|'decade'|'title';label:string;ids:readonly number[]};
/** Squares run left to right, top to bottom. `fits` holds every title that works in each one. */
export type TtBoard={seed:string;cols:TtAxis[];rows:TtAxis[];fits:number[][]};
export const ttLines:readonly (readonly [number,number,number])[]=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
export const colOf=(b:TtBoard,cell:number)=>b.cols[cell%3],rowOf=(b:TtBoard,cell:number)=>b.rows[Math.floor(cell/3)];

const where=(ok:(t:RsTitle)=>boolean)=>ttBank.flatMap((t,i)=>ok(t)?[i]:[]);
/** Nobody can agree how many words "Spider-Man" is, so those titles never turn up as a wrong answer to a word count. */
const plainWords=(title:string)=>!/[-–—·/&]/.test(title);
const words=(title:string)=>title.trim().split(/\s+/).length;
const rules:readonly TtAxis[]=[
 ...[1990,2000,2010].map(y=>({kind:'decade' as const,label:y<2000?'1990s':`${y}s`,ids:where(t=>t.year>=y&&t.year<y+10)})),
 {kind:'title',label:'Title is one word',ids:where(t=>plainWords(t.title)&&words(t.title)===1)},
 {kind:'title',label:'Title is two words',ids:where(t=>plainWords(t.title)&&words(t.title)===2)},
 {kind:'title',label:'Starts with “The”',ids:where(t=>/^The /.test(t.title))},
 {kind:'title',label:'Has a digit in it',ids:where(t=>/\d/.test(t.title))},
];
const wordRule=(a:TtAxis)=>/ words?$/.test(a.label);
const people:readonly TtAxis[]=(()=>{
 const cast=new Map<string,number[]>(),dirs=new Map<string,number[]>();
 ttBank.forEach((t,i)=>{
  for(const n of new Set(t.cast))cast.set(n,[...(cast.get(n)??[]),i]);
  for(const n of new Set(directorsOf(t)))dirs.set(n,[...(dirs.get(n)??[]),i]);
 });
 const list=(m:Map<string,number[]>,kind:'star'|'director',min:number)=>[...m].filter(([,ids])=>ids.length>=min).map(([label,ids])=>({kind,label,ids}));
 return [...list(cast,'star',8),...list(dirs,'director',6)].sort((a,b)=>a.label<b.label?-1:a.label>b.label?1:a.kind<b.kind?-1:1);
})();
const sets=new WeakMap<TtAxis,Set<number>>();
const both=(a:TtAxis,b:TtAxis)=>{let s=sets.get(b);if(!s)sets.set(b,s=new Set(b.ids));return a.ids.filter(i=>s.has(i));};
/** Can all nine squares be filled with nine different titles? */
export function canFill(fits:readonly (readonly number[])[]){
 const home=new Map<number,number>();
 const seat=(cell:number,seen:Set<number>):boolean=>fits[cell].some(id=>{
  if(seen.has(id))return false;seen.add(id);
  const now=home.get(id);if(now!==undefined&&!seat(now,seen))return false;
  home.set(id,cell);return true;
 });
 return fits.every((_,cell)=>seat(cell,new Set()));
}
/** Somebody who has shared a film with all three names across the top. One film each is enough, as long as there are a few to find. */
const linkRow=(cols:readonly TtAxis[])=>people.filter(a=>{
 if(cols.some(c=>c.label===a.label))return false;
 const n=cols.map(c=>both(c,a).length);return n.every(x=>x>0)&&n.reduce((t,x)=>t+x,0)>=4;
});
const pickCols=(from:readonly TtAxis[],rng:()=>number)=>{
 const cols=shuffle(from,rng).slice(0,3);
 return new Set(cols.map(c=>c.label)).size===3&&cols.filter(c=>c.kind==='director').length<2?cols:null;
};
/** Three big names across the top. Down the side: rules about the title or the year, and on every third board or so somebody they have all worked with. */
export function buildTtBoard(seed:string):TtBoard{
 const rng=seededRng(`tic:${seed}`),linked=rng()<.35;
 for(let tries=0;tries<6000;tries++){
  // The rules are drawn first, so a rare one turns up as often as a common one.
  let rows=shuffle(rules,rng).slice(0,linked?2:3);
  if(rows.every(r=>r.kind==='decade')||rows.filter(wordRule).length>1)continue;
  for(let k=0;k<40;k++){
   const good=people.filter(p=>rows.every(r=>both(p,r).length>=2));if(good.length<3)break;
   const cols=pickCols(good,rng);if(!cols)continue;
   if(linked){const links=linkRow(cols);if(!links.length)continue;rows=[...rows,shuffle(links,rng)[0]];}
   const side=shuffle(rows,rng),fits=side.flatMap(r=>cols.map(c=>both(c,r)));
   if(canFill(fits))return {seed,cols,rows:side,fits};
   break;
  }
 }
 throw new Error('No board for this seed');
}

/* ---------- Playing it ---------- */
/** `id` is the title somebody named, or null when they passed or ran out of time. */
export type TtMove={cell:number;id:number|null};
export type TtEntry=TtMove&{side:Side;hit:boolean;steal:boolean};
export type TtSquare={side:Side;id:number}|null;
export type TtEnd={winner:Side|null;line:readonly number[]|null};
export type TtState={squares:TtSquare[];turn:Side;steals:[number,number];used:number[];log:TtEntry[];end:TtEnd|null};
export const startTt=():TtState=>({squares:Array(9).fill(null),turn:0,steals:[ttSteals,ttSteals],used:[],log:[],end:null});
export const other=(s:Side):Side=>s===0?1:0;
export const squaresOf=(s:Pick<TtState,'squares'>,side:Side)=>s.squares.filter(q=>q?.side===side).length;

/** What still works in a square. A title counts once a game, unless an open square has nothing else left. */
export function answersFor(b:TtBoard,s:TtState,cell:number):number[]{
 const fresh=b.fits[cell].filter(id=>!s.used.includes(id));
 return fresh.length||s.squares[cell]?fresh:[...b.fits[cell]];
}
export function canPlay(b:TtBoard,s:TtState,cell:number){
 const q=s.squares[cell];
 if(s.end||!(cell>=0&&cell<9))return false;
 return !q||q.side!==s.turn&&s.steals[s.turn]>0&&answersFor(b,s,cell).length>0;
}
function verdict(s:Pick<TtState,'squares'|'log'>):TtEnd|null{
 for(const line of ttLines){const [a,b,c]=line.map(i=>s.squares[i]);if(a&&a.side===b?.side&&a.side===c?.side)return {winner:a.side,line};}
 if(s.squares.some(q=>!q)&&s.log.length<ttMaxTurns)return null;
 const x=squaresOf(s,0),o=squaresOf(s,1);
 return {winner:x===o?null:x>o?0:1,line:null};
}
/** One turn. A move the rules don't allow hands back the same state. Trying a steal spends it, hit or miss. */
export function playTt(b:TtBoard,s:TtState,m:TtMove):TtState{
 if(!canPlay(b,s,m.cell))return s;
 const side=s.turn,steal=!!s.squares[m.cell]&&m.id!==null,hit=m.id!==null&&answersFor(b,s,m.cell).includes(m.id);
 const squares=hit?s.squares.map((q,i)=>i===m.cell?{side,id:m.id!}:q):s.squares;
 const steals:[number,number]=[...s.steals];if(steal)steals[side]--;
 const next={squares,steals,turn:other(side),used:hit?[...s.used,m.id!]:s.used,log:[...s.log,{...m,side,hit,steal}]};
 return {...next,end:verdict(next)};
}
/** Null when a move in the list could not have happened. */
export function replayTt(b:TtBoard,moves:readonly TtMove[]):TtState|null{
 let s=startTt();
 for(const m of moves){const n=playTt(b,s,m);if(n===s)return null;s=n;}
 return s;
}

/** Four posters, one of which fits. The others fit one side of the square, so half an answer is not enough. `pictured` keeps titles without a poster out of it. */
export function ttOptions(b:TtBoard,s:TtState,cell:number,pictured:(id:number)=>boolean=()=>true):number[]{
 const rng=seededRng(`tic:${b.seed}:${s.log.length}:${cell}`),fits=b.fits[cell],col=colOf(b,cell),row=rowOf(b,cell);
 const answers=shuffle(answersFor(b,s,cell),rng),out=[answers.find(pictured)??answers[0]];
 const sides=[col,row],names=sides.filter(a=>a.kind==='star'||a.kind==='director');
 // Nobody should lose a turn to a cameo or a credit further down the list: no other part of a series that person is in.
 const fair=(id:number)=>!fits.includes(id)&&!s.used.includes(id)
  &&(!sides.some(wordRule)||plainWords(ttBank[id].title))
  &&names.every(a=>a.ids.includes(id)||!peopleOf(ttBank[id]).has(a.label)&&!a.ids.some(i=>sameFranchise(ttBank[i].title,ttBank[id].title)))
  &&!out.some(o=>sameFranchise(ttBank[o].title,ttBank[id].title));
 const take=(ids:readonly number[],n:number)=>{for(const id of shuffle(ids,rng).filter(pictured)){if(n<=0||out.length>=ttChoices)return;if(fair(id)){out.push(id);n--;}}};
 take(col.ids,2);take(row.ids,ttChoices);take(ttBank.map((_,i)=>i),ttChoices);
 return shuffle(out,rng);
}

/* ---------- Typing a title ---------- */
const keys=ttBank.map(t=>titleKey(t.title)),plain=ttBank.map(t=>t.title.toLowerCase().normalize('NFKD').replace(/[̀-ͯ’'.:,!?]/g,''));
/** Titles that match what has been typed so far, best first. Never says which ones fit. */
export function findTitles(text:string,max=5):number[]{
 const q=text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ’'.:,!?]/g,'').trim().replace(/\s+/g,' ');if(q.length<2)return [];
 const key=titleKey(text),rank=(i:number)=>sameTitle(keys[i],key)?0:plain[i].startsWith(q)||plain[i].startsWith(`the ${q}`)?1:plain[i].includes(` ${q}`)?2:plain[i].includes(q)?3:9;
 return ttBank.map((_,i)=>[rank(i),i] as const).filter(([r])=>r<9).sort((a,b)=>a[0]-b[0]||plain[a[1]].length-plain[b[1]].length||a[1]-b[1]).slice(0,max).map(([,i])=>i);
}

/* ---------- The bot ---------- */
export const ttBots=[
 {value:'intern',label:'Intern',hint:'Fetches the coffee',knows:.5,plans:.35},
 {value:'critic',label:'Critic',hint:'Has seen most things',knows:.7,plans:.85},
 {value:'oracle',label:'Oracle',hint:'Reads credits for fun',knows:.9,plans:1},
] as const;
export type TtBot=typeof ttBots[number]['value'];
const lineFor=(s:TtState,side:Side,cell:number)=>ttLines.some(l=>l.includes(cell)&&l.every(i=>i===cell||s.squares[i]?.side===side));
export function botMove(b:TtBoard,s:TtState,level:TtBot,rng:()=>number):TtMove{
 const bot=ttBots.find(x=>x.value===level)!,me=s.turn,them=other(me),cells=[0,1,2,3,4,5,6,7,8].filter(c=>canPlay(b,s,c));
 const open=cells.filter(c=>!s.squares[c]),thinks=rng()<bot.plans;
 const worth=(c:number)=>{
  if(lineFor(s,me,c))return s.squares[c]?90:100;
  if(s.squares[c])return -1;
  if(lineFor(s,them,c))return 80;
  return ttLines.filter(l=>l.includes(c)&&l.every(i=>s.squares[i]?.side!==them)).reduce((n,l)=>n+1+2*l.filter(i=>s.squares[i]?.side===me).length,0)+rng();
 };
 const pool=thinks||!open.length?cells:open,cell=thinks?pool.map(c=>[worth(c),c]).sort((x,y)=>y[0]-x[0])[0][1]:pool[Math.floor(rng()*pool.length)];
 const right=answersFor(b,s,cell);
 if(rng()<bot.knows)return {cell,id:right[Math.floor(rng()*right.length)]};
 const wrong=ttOptions(b,s,cell).filter(id=>!b.fits[cell].includes(id));
 return {cell,id:wrong[Math.floor(rng()*wrong.length)]??null};
}

/* ---------- A whole game in a link ---------- */
export type TtAnswer='pick'|'type';
export type TtGame={seed:string;answer:TtAnswer;clock:boolean;names:[string,string];moves:TtMove[]};
/** Four letters that stand for a title, so a link still works if the list of titles is reordered. */
export function titleCode(title:string){let h=2166136261;for(let i=0;i<title.length;i++){h^=title.charCodeAt(i);h=Math.imul(h,16777619);}return ((h>>>0)%36**4).toString(36).padStart(4,'0');}
const byCode=new Map(ttBank.map((t,i)=>[titleCode(t.title),i]));
const pass='____';
/** Full stops separate the parts of a link. */
export const ttName=(v:unknown)=>cleanName(v).replace(/[.​-‏‪-‮⁦-⁩]/g,'');
export const encodeMoves=(moves:readonly TtMove[])=>moves.map(m=>`${m.cell}${m.id===null?pass:titleCode(ttBank[m.id].title)}`).join('');
export function decodeMoves(code:string):TtMove[]|null{
 if(code.length>ttMaxTurns*5||!/^(?:[0-8](?:[0-9a-z]{4}|____))*$/.test(code))return null;
 const out:TtMove[]=[];
 for(let i=0;i<code.length;i+=5){const t=code.slice(i+1,i+5),id=t===pass?null:byCode.get(t);if(id===undefined)return null;out.push({cell:Number(code[i]),id});}
 return out;
}
const enc=(s:string)=>encodeURIComponent(s.trim()).replace(/[!'()*]/g,c=>`%${c.charCodeAt(0).toString(16).toUpperCase()}`);
export const ttLink=(g:TtGame)=>`${ttUrl}${g.seed}.${g.answer==='pick'?'p':'t'}${g.clock?1:0}.${enc(g.names[0])}.${enc(g.names[1])}.${encodeMoves(g.moves)}`;
/** Reads the value of `?tic=`. Null for anything that is not a game that could have been played. */
export function parseTtLink(code:string|null|undefined):TtGame|null{
 const p=(code??'').split('.');
 if(p.length!==5||!/^[a-z0-9]{4,12}$/.test(p[0])||!/^[pt][01]$/.test(p[1]))return null;
 const moves=decodeMoves(p[4]);if(!moves||!replayTt(buildTtBoard(p[0]),moves))return null;
 return {seed:p[0],answer:p[1][0]==='p'?'pick':'type',clock:p[1][1]==='1',names:[ttName(p[2]),ttName(p[3])],moves};
}

/* ---------- What this device remembers ---------- */
export type TtRival='text'|'friend'|'bot';
export type TtPrefs={rival:TtRival;bot:TtBot;answer:TtAnswer;clock:boolean;names:[string,string]};
export type TtSaved=TtGame&{side:Side;at:number};
export type TtStore={prefs:TtPrefs;games:TtSaved[]};
export const ttKeep=12;
export const ttDefaults:TtPrefs={rival:'bot',bot:'critic',answer:'pick',clock:true,names:['','']};
export function parseTtStore(raw:string|null|undefined):TtStore{
 try{
  const d=JSON.parse(raw||'{}')??{},p=d.prefs??{};
  const games=(Array.isArray(d.games)?d.games:[]).slice(0,ttKeep).flatMap((g:Record<string,unknown>)=>{
   const moves=typeof g?.moves==='string'?decodeMoves(g.moves):null;
   if(!moves||typeof g.seed!=='string'||!/^[a-z0-9]{4,12}$/.test(g.seed)||(g.side!==0&&g.side!==1))return [];
   const names=Array.isArray(g.names)?g.names:[];
   return [{seed:g.seed,answer:g.answer==='type'?'type':'pick',clock:g.clock!==false,names:[ttName(names[0]),ttName(names[1])],moves,side:g.side,at:Number.isFinite(g.at)?g.at:0} as TtSaved];
  });
  return {games,prefs:{rival:['text','friend','bot'].includes(p.rival)?p.rival:ttDefaults.rival,bot:ttBots.some(b=>b.value===p.bot)?p.bot:ttDefaults.bot,
   answer:p.answer==='type'?'type':'pick',clock:p.clock!==false,names:[ttName(p.names?.[0]),ttName(p.names?.[1])]}};
 }catch{return {prefs:{...ttDefaults,names:['','']},games:[]};}
}
export const writeTtStore=(s:TtStore)=>JSON.stringify({prefs:s.prefs,games:s.games.map(g=>({...g,moves:encodeMoves(g.moves)}))});
export const saveGame=(s:TtStore,g:TtSaved):TtStore=>({...s,games:[g,...s.games.filter(x=>x.seed!==g.seed)].slice(0,ttKeep)});
/**
 * Which side of a texted game this device plays, and how far the game has got.
 * A turn already taken here stands, so opening an old link again is not a second go.
 */
export function openGame(saved:readonly TtSaved[],link:TtGame):TtSaved&{known:boolean}{
 const mine=saved.find(g=>g.seed===link.seed),side=(link.moves.length%2) as Side;
 if(!mine)return {...link,side,at:0,known:false};
 const a=encodeMoves(mine.moves),b=encodeMoves(link.moves);
 return b.startsWith(a)&&b.length>a.length?{...link,side:mine.side,at:mine.at,known:true}:{...mine,known:true};
}

/* ---------- Sharing ---------- */
export const ttGrid=(s:Pick<TtState,'squares'>)=>[0,3,6].map(r=>s.squares.slice(r,r+3).map(q=>q?q.side===0?'❌':'⭕':'⬜').join('')).join('\n');
export function ttResultLine(s:TtState,names:readonly [string,string]){
 if(!s.end)return '';
 return s.end.winner===null?'Dead even. Rematch?':s.end.line?`${names[s.end.winner]} got three in a row.`:`${names[s.end.winner]} took it on squares, ${squaresOf(s,s.end.winner)} to ${squaresOf(s,other(s.end.winner))}.`;
}
/** Marks only, never a title. */
export const ttShareText=(s:TtState,names:readonly [string,string])=>`Three Clues · Tic Tac Show\n${names[0]} ❌ vs ⭕ ${names[1]}\n${ttGrid(s)}\n${ttResultLine(s,names)}\n${ttUrl}1`;
/** The message that carries a texted game back and forth. */
export function ttTurnText(g:TtGame,s:TtState,names:readonly [string,string]){
 const last=s.log.at(-1),line=s.end?ttResultLine(s,names):last?.hit?last.steal?'I just stole your square. Your move.':'Took a square. Your move.':'I missed. Your move, don’t waste it.';
 return `Tic Tac Show 🎬\n${ttGrid(s)}\n${line}\n${ttLink(g)}`;
}
export function ttCardData(s:TtState,names:readonly [string,string]):ShareCardData{
 const w=s.end?.winner??null,side=w??0;
 return {kind:'tic',mode:'TIC TAC SHOW',subtitle:w===null?`${names[0]} and ${names[1]} finished level`:`${names[w]} beat ${names[other(w)]}`,score:squaresOf(s,side),scoreLabel:'SQUARES',
  cells:s.squares.map(q=>!q?'skip':q.side===side?'c1':'miss'),
  stats:[{label:'WON BY',value:w===null?'NOBODY':s.end?.line?'THREE IN A ROW':'SQUARES'},{label:'TURNS',value:String(s.log.length)}],
  badge:w===null?'DRAW':'WINNER',gridTitle:'SQUARE BY SQUARE',legend:[['c1',names[side].toUpperCase()],['miss',names[other(side)].toUpperCase()],['skip','OPEN']],tagline:w===null?'Settle it.':'Your move.'};
}
