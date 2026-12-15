// Red String: sixteen posters, four secret groups of four. Every group shares a star or a director.
// Pure rules only (no DOM, no clock), so a seed lays out the same board on every device.
import records from '../data/movie-expansion.json' with {type:'json'};
import type {Movie} from './movie-bank.ts';
import {shuffle} from './practice.ts';
import {liveStreak,rewindDay,rewindNumber,seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export type RsTitle={title:string;year:number;cast:string[];director:string;region:Movie['region']};
/** The titles with real credits (up to four billed names and a director, from the checked-in TMDB snapshot). */
export const rsBank:readonly RsTitle[]=records as RsTitle[];

export const rsGroups=4,rsGroupSize=4,rsHearts=4,rsMaxClues=3;
export const rsGroupPoints=200,rsHeartPoints=50,rsClueCost=75;
export const rsMaxPoints=rsGroups*rsGroupPoints+rsHearts*rsHeartPoints;
export const rsStorageKey='three-clues-string-v1';
export const rsUrl='https://movie-in-three-clues.vercel.app/?string=';
export const rsLevels=[
 {value:'stars',label:'Big names',hint:'Household names with a long list of hits'},
 {value:'deep',label:'Deep cuts',hint:'Trickier links, for people who read the credits'},
] as const;
export type RsLevel=typeof rsLevels[number]['value'];
/** Someone with this many titles in the bank counts as a big name. */
export const rsBigName=7;

/* ---------- Who links what ---------- */
export type RsRole='star'|'director';
/** Co-directors are stored as one comma separated name. */
export const directorsOf=(t:Pick<RsTitle,'director'>)=>t.director.split(/\s*,\s*/).filter(Boolean);
export const peopleOf=(t:RsTitle)=>new Set([...t.cast,...directorsOf(t)]);
const inRole=(t:RsTitle,name:string,role:RsRole)=>(role==='star'?t.cast:directorsOf(t)).includes(name);
const filler=new Set(['the','a','an','of','and','in','to','for','with','my','from']);
const titleWords=(s:string)=>(s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ’']/g,'').match(/[a-z0-9]+/g)??[]).filter(w=>!filler.has(w));
/** Series whose titles have no word in common. */
const sagas:readonly RegExp[]=[
 /^(Divergent|Insurgent|Allegiant)$/,/^(Casino Royale|Quantum of Solace|Skyfall|Spectre|GoldenEye|Tomorrow Never Dies|The World Is Not Enough|Die Another Day)$/,
 /Batman|Dark Knight|^Man of Steel$|Superman/,/^X2$|X-Men|Wolverine|^Deadpool$/,/Avengers|Iron Man|Captain America|^Thor\b|Ant-Man|Guardians of the Galaxy/,
 /Fast|Furious/,/Hobbit|Lord of the Rings/,/Twilight/,/^(Pitch Black|The Chronicles of Riddick|Riddick)$/,/^(Alien|Aliens|Prometheus)\b/,
 /^(The Silence of the Lambs|Hannibal|Red Dragon)$/,/^(The Da Vinci Code|Angels & Demons|Inferno)$/,/Snow White and the Huntsman|^The Huntsman/,/^Shrek|Puss in Boots/,
];
/** Sequels would give a group away, so two titles that open alike or share a longer word never meet on a board. */
export function sameFranchise(a:string,b:string){
 const x=titleWords(a),y=titleWords(b);
 const open=(w='')=>w.replace(/\d+$/,'')||w;
 return open(x[0])===open(y[0])||sagas.some(r=>r.test(a)&&r.test(b))||x.some(w=>w.length>=4&&y.includes(w));
}

/* ---------- The board ---------- */
export type RsGroup={name:string;role:RsRole;ids:number[]};
/** Groups run from the best-known name to the least. `tiles` is the order on the wall. */
export type RsBoard={tiles:number[];groups:RsGroup[]};
type Link={name:string;role:RsRole;ids:number[];fame:number};
function linksFor(ids:readonly number[],bank:readonly RsTitle[]):Link[]{
 const seen=new Set<string>(),map=new Map<string,Link>(),fame=new Map<string,number>();
 for(const id of ids){
  const t=bank[id];if(!t||seen.has(t.title))continue;seen.add(t.title);
  for(const name of peopleOf(t))fame.set(name,(fame.get(name)??0)+1);
  for(const [role,names] of [['star',t.cast],['director',directorsOf(t)]] as const)for(const name of new Set(names)){
   const key=`${role}:${name}`,link=map.get(key);
   if(link)link.ids.push(id);else map.set(key,{name,role,ids:[id],fame:0});
  }
 }
 return [...map.values()].filter(l=>l.ids.length>=rsGroupSize).map(l=>({...l,fame:fame.get(l.name)??0}));
}
const crowd=(tiles:readonly number[],bank:readonly RsTitle[])=>{
 const n=new Map<string,number>();for(const id of tiles)for(const p of peopleOf(bank[id]))n.set(p,(n.get(p)??0)+1);return n;
};
/** Fair means the four groups are the only sets of four on the wall that anybody links. */
export function fairBoard(groups:readonly RsGroup[],bank:readonly RsTitle[]){
 const tiles=groups.flatMap(g=>g.ids);
 if(groups.length!==rsGroups||new Set(tiles).size!==rsGroups*rsGroupSize)return false;
 const n=crowd(tiles,bank);
 if(groups.some(g=>n.get(g.name)!==rsGroupSize||g.ids.some(id=>!inRole(bank[id],g.name,g.role))))return false;
 for(const [name,count] of n)if(count>=rsGroupSize&&!groups.some(g=>g.name===name)){
  // Four titles that share two people are still one answer. Anything else is a second solution.
  if(count>rsGroupSize||!groups.some(g=>g.ids.every(id=>peopleOf(bank[id]).has(name))))return false;
 }
 return true;
}
/** Red herrings: how many posters also share somebody with a poster in another group. */
export function herrings(groups:readonly RsGroup[],bank:readonly RsTitle[]){
 const home=new Map<string,Set<number>>();
 groups.forEach((g,i)=>g.ids.forEach(id=>peopleOf(bank[id]).forEach(p=>{const s=home.get(p)??new Set<number>();s.add(i);home.set(p,s);})));
 return groups.flatMap(g=>g.ids).filter(id=>[...peopleOf(bank[id])].some(p=>(home.get(p)?.size??0)>1)).length;
}
const lineups=48;
/** `ids` must be in a stable order. Tries a fixed number of line-ups and keeps the fair one with the most red herrings. */
export function buildRsBoard(ids:readonly number[],bank:readonly RsTitle[],seed:string,level:RsLevel|'daily'):RsBoard|null{
 const rng=seededRng(`string:${level}:${seed}`),links=linksFor(ids,bank);
 const big=links.filter(l=>l.fame>=rsBigName),deep=links.filter(l=>l.fame<rsBigName);
 let best:RsGroup[]|null=null,bestScore=-1;
 for(let round=0,fair=0;round<600&&fair<lineups;round++){
  const a=shuffle(big,rng),b=shuffle(deep,rng),picks=level==='stars'?a.slice(0,4):level==='deep'?[...a.slice(0,1),...b.slice(0,3)]:[...a.slice(0,2),...b.slice(0,2)];
  if(new Set(picks.map(p=>p.name)).size<rsGroups)continue;
  const groups:RsGroup[]=[],used:number[]=[];
  for(const p of picks){
   const mine:number[]=[];
   for(const id of shuffle(p.ids,rng)){
    if(mine.length===rsGroupSize)break;
    const who=peopleOf(bank[id]);
    if(picks.some(o=>o!==p&&who.has(o.name))||[...used,...mine].some(o=>sameFranchise(bank[o].title,bank[id].title)))continue;
    mine.push(id);
   }
   if(mine.length<rsGroupSize)break;
   used.push(...mine);groups.push({name:p.name,role:p.role,ids:mine});
  }
  if(!fairBoard(groups,bank))continue;
  fair++;
  const score=herrings(groups,bank);
  if(score>bestScore){best=groups;bestScore=score;}
 }
 if(!best)return null;
 const fame=(g:RsGroup)=>links.find(l=>l.name===g.name)?.fame??0;
 return {tiles:shuffle(best.flatMap(g=>g.ids),rng),groups:[...best].sort((x,y)=>fame(y)-fame(x))};
}
export const groupOf=(board:RsBoard,id:number)=>board.groups.findIndex(g=>g.ids.includes(id));

/* ---------- Playing it ---------- */
export type RsKind='daily'|'free';
export type RsRun={
 kind:RsKind;level:RsLevel;seed:string;board:RsBoard;
 tries:number[][];  // every guess that counted, four poster ids each
 solved:number[];   // group numbers, in the order they were found
 clues:number[];    // groups whose link was bought
 hearts:number;over:boolean;
};
export const startRs=(kind:RsKind,level:RsLevel,seed:string,board:RsBoard):RsRun=>({kind,level,seed,board,tries:[],solved:[],clues:[],hearts:rsHearts,over:false});
export type RsVerdict='hit'|'close'|'miss'|'repeat'|'invalid';
const sameFour=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every(id=>b.includes(id));
/** Checks four posters. `close` means three of them belong together. A repeat or an invalid guess costs nothing. */
export function judge(run:RsRun,picks:readonly number[]):RsVerdict{
 if(run.over||picks.length!==rsGroupSize||new Set(picks).size!==rsGroupSize)return 'invalid';
 const homes=picks.map(id=>groupOf(run.board,id));
 if(homes.some(h=>h<0||run.solved.includes(h)))return 'invalid';
 if(run.tries.some(t=>sameFour(t,picks)))return 'repeat';
 const most=Math.max(...homes.map(h=>homes.filter(o=>o===h).length));
 return most===rsGroupSize?'hit':most===rsGroupSize-1?'close':'miss';
}
export function pullString(run:RsRun,picks:readonly number[]):RsRun{
 const v=judge(run,picks);if(v==='invalid'||v==='repeat')return run;
 const tries=[...run.tries,[...picks]];
 if(v!=='hit'){const hearts=run.hearts-1;return {...run,tries,hearts,over:hearts<=0};}
 const solved=[...run.solved,groupOf(run.board,picks[0])];
 // With three groups found the last four posters can only be one thing.
 if(solved.length===rsGroups-1)solved.push(run.board.groups.findIndex((_,i)=>!solved.includes(i)));
 return {...run,tries,solved,over:solved.length>=rsGroups};
}
/** A clue names the link of the hardest group still open. */
export function nextClue(run:RsRun):number{
 if(run.over||run.clues.length>=rsMaxClues)return -1;
 for(let i=rsGroups-1;i>=0;i--)if(!run.solved.includes(i)&&!run.clues.includes(i))return i;
 return -1;
}
export function buyRsClue(run:RsRun):RsRun{const i=nextClue(run);return i<0?run:{...run,clues:[...run.clues,i]};}
export const rsWon=(run:Pick<RsRun,'solved'>)=>run.solved.length>=rsGroups;
/** 200 a group, 50 for each heart left once all four are found, minus 75 a clue. */
export const rsPoints=(run:Pick<RsRun,'solved'|'hearts'|'clues'>)=>Math.max(0,run.solved.length*rsGroupPoints+(rsWon(run)?run.hearts*rsHeartPoints:0)-run.clues.length*rsClueCost);
export const rsMistakes=(run:Pick<RsRun,'hearts'>)=>rsHearts-run.hearts;
export const linkLine=(g:Pick<RsGroup,'role'>)=>g.role==='star'?'in the cast of all four':'directed all four';

/* ---------- Saved progress (this browser only) ---------- */
export type RsSave={bests:Partial<Record<RsLevel,number>>;daily?:{day:string;tries:number[][];clues:number[]};streak:{days:number;last:string}};
const whole=(v:unknown,max=1e6)=>typeof v==='number'&&Number.isFinite(v)&&v>0?Math.min(max,Math.floor(v)):0;
const isDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v);
const isId=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=0;
export function parseRsSave(raw:string|null|undefined):RsSave{
 const out:RsSave={bests:{},streak:{days:0,last:''}};
 try{
  const d=JSON.parse(raw||'{}');if(!d||typeof d!=='object')return out;
  for(const {value} of rsLevels){const b=whole(d.bests?.[value],rsMaxPoints);if(b)out.bests[value]=b;}
  if(isDay(d.daily?.day)&&Array.isArray(d.daily.tries))out.daily={day:d.daily.day,
   tries:d.daily.tries.filter((t:unknown)=>Array.isArray(t)&&t.length===rsGroupSize&&t.every(isId)).slice(0,rsHearts+rsGroups),
   clues:(Array.isArray(d.daily.clues)?d.daily.clues:[]).filter((c:unknown)=>isId(c)&&c<rsGroups).slice(0,rsMaxClues)};
  if(isDay(d.streak?.last))out.streak={days:whole(d.streak.days),last:d.streak.last};
 }catch{}
 return out;
}
/** Rebuilds today's board from the saved guesses, so a refresh never hands a heart back. */
export function replayRs(seed:string,board:RsBoard,saved?:{tries:readonly number[][];clues:readonly number[]}):RsRun{
 const run=(saved?.tries??[]).reduce((r,t)=>pullString(r,t),startRs('daily','stars',seed,board));
 return {...run,clues:[...new Set(saved?.clues??[])]};
}
export function saveRsDaily(save:RsSave,day:string,run:Pick<RsRun,'tries'|'clues'|'over'>):RsSave{
 const streak=run.over&&save.streak.last!==day?{days:liveStreak(save.streak,day)+1,last:day}:save.streak;
 return {...save,daily:{day,tries:run.tries,clues:run.clues},streak};
}
export function saveRsBest(save:RsSave,level:RsLevel,points:number):{save:RsSave;isBest:boolean}{
 const isBest=points>(save.bests[level]??0);
 return {save:isBest?{...save,bests:{...save.bests,[level]:points}}:save,isBest};
}
export {rewindDay as rsDay,rewindNumber as rsNumber};
export const rsDailySeed=(day:string)=>`daily:${day}`;

/* ---------- Links and sharing: colours only, never a title or a name ---------- */
export type RsChallenge={level:RsLevel;seed:string;target:number};
export function parseRsChallenge(value:string|null|undefined):RsChallenge|null{
 const m=/^([a-z]+)\.([a-z0-9]{4,12})\.(\d{1,4})$/.exec(value??''),level=m&&rsLevels.find(l=>l.value===m[1])?.value;
 return m&&level?{level,seed:m[2],target:Math.min(rsMaxPoints,Number(m[3]))}:null;
}
export const rsChallengeUrl=(run:Pick<RsRun,'level'|'seed'|'solved'|'hearts'|'clues'>)=>`${rsUrl}${run.level}.${run.seed}.${rsPoints(run)}`;
const squares=['🟩','🟨','🟦','🟪'];
export function rsShareText(run:RsRun,day:string){
 const rows=run.tries.map(t=>t.map(id=>squares[groupOf(run.board,id)]??'⬛').join('')).join('\n'),n=run.clues.length;
 const line=`${rsPoints(run)} pts · ${run.solved.length}/${rsGroups} groups${n?` · ${n} ${n===1?'clue':'clues'}`:''}`;
 return run.kind==='daily'
  ?`Three Clues · Daily String #${rewindNumber(day)} 📌\n${rows}\n${line}\n${rsUrl}1`
  :`Three Clues · Red String 📌\n${rows}\n${line}\nSame board, your turn: ${rsChallengeUrl(run)}`;
}
export function rsCardData(run:RsRun,day:string,isBest:boolean):ShareCardData{
 return {kind:'string',mode:run.kind==='daily'?'DAILY STRING':'RED STRING',subtitle:run.kind==='daily'?`Board #${rewindNumber(day)} · ${day}`:`Free board · ${rsLevels.find(l=>l.value===run.level)?.label??''}`,
  score:rsPoints(run),scoreLabel:'POINTS',cells:run.tries.length?run.tries.map(t=>t.every(id=>groupOf(run.board,id)===groupOf(run.board,t[0]))?'placed':'miss'):['miss'],
  stats:[{label:'GROUPS',value:`${run.solved.length}/${rsGroups}`},{label:'MISTAKES',value:String(rsMistakes(run))},{label:'CLUES',value:String(run.clues.length)}],
  badge:isBest&&rsPoints(run)>0?'NEW BEST':undefined,gridTitle:'PULL BY PULL',legend:[['placed','LINKED'],['miss','SNAPPED']],tagline:'It’s all connected.'};
}
