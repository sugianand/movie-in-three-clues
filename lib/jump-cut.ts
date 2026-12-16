// Jump Cut: a pile of three-second movie games. One word tells you what to do, then it cuts to the next one, faster every time.
// Pure rules only (no DOM, no clock): a seed deals the same cuts on every device, and the screen says whether each one came off.
import {cleanCap,clueLeaks} from './cap.ts';
import type {Movie} from './movie-bank.ts';
import {practicePools,shuffle,type PracticePool} from './pools.ts';
import {sameFranchise} from './redstring.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export const jcStorageKey='three-clues-jump-v1';
export const jcUrl='https://movie-in-three-clues.vercel.app/?jump=';
export const jcLives=3,jcReel=9,jcCalmCuts=18,jcMax=180;

export type JcKind='clap'|'focus'|'find'|'pop'|'older'|'crank'|'fix'|'hush'|'dodge'|'catch'|'still'|'flip'|'fill'|'wipe'|'name'|'boss';
/**
 * `ms` is the time at normal speed and `least` the shortest it ever gets. `keep` marks the ones you win by lasting the clock out,
 * and `beat` the ones that are only about timing, so the version without a clock leaves them out.
 */
export const jcGames:Record<JcKind,{order:string;how:string;keys:string;ms:number;least:number;keep?:true;beat?:true}>={
 clap:{order:'Clap!',how:'Tap when the needle is in the green',keys:'Space claps',ms:4600,least:2400,beat:true},
 focus:{order:'Focus!',how:'Slide until the picture is sharp',keys:'← → turn the lens',ms:4800,least:2700},
 find:{order:'Find it!',how:'Move the torch, then tap the poster',keys:'Tab to look, Enter to pick',ms:5200,least:3000},
 pop:{order:'Pop!',how:'Tap every kernel',keys:'Space pops one',ms:4200,least:2200},
 older:{order:'Older!',how:'Tap the one that came out first',keys:'← or →',ms:4400,least:2400},
 crank:{order:'Roll it!',how:'Spin the crank to run the film',keys:'Tap Space, fast',ms:4600,least:2600},
 fix:{order:'Fix it!',how:'Tap the two pieces that are swapped',keys:'Tab and Enter',ms:5200,least:3000},
 hush:{order:'Hush!',how:'Tap every phone that lights up',keys:'Space shushes one',ms:4600,least:2500},
 dodge:{order:'Dodge!',how:'Slide away from the spoilers',keys:'← → move',ms:4600,least:3000,keep:true,beat:true},
 catch:{order:'Catch!',how:'Slide the bucket under the popcorn',keys:'← → move',ms:4800,least:3100,keep:true,beat:true},
 still:{order:'Don’t touch!',how:'Hands off. Really.',keys:'Press nothing',ms:3400,least:2200,keep:true,beat:true},
 flip:{order:'Flip it!',how:'Tap the poster that’s upside down',keys:'Tab and Enter',ms:3900,least:2000},
 fill:{order:'Fill it!',how:'Tap the missing letter',keys:'1 to 3',ms:4400,least:2400},
 wipe:{order:'Wipe!',how:'Rub the dust off the poster',keys:'Tap Space, fast',ms:4400,least:2500},
 name:{order:'Name it!',how:'Which title is this?',keys:'1 to 3',ms:4600,least:2700},
 boss:{order:'Three clues!',how:'One poster fits all three',keys:'1 to 4',ms:14000,least:9500},
};
/** Every kind that turns up in the pile, in the order the collection shows them. */
export const jcKinds=(Object.keys(jcGames) as JcKind[]).filter(k=>k!=='boss');
export type Cut={
 kind:JcKind;nth:number;hard:0|1|2;speed:number;ms:number;
 ids:number[];            // titles on screen
 answer:number;           // index into ids or options
 options:string[];clues:string[];
 dice:number[];           // sixteen numbers from 0 to 1, for where things go
 why:string;              // what the answer was, for the blooper reel
};

/* ---------- Speed ---------- */
/** Two steps a reel: halfway through, and after the boss. */
export const jcStep=(nth:number)=>Math.floor(nth/jcReel)*2+(nth%jcReel>=4?1:0);
export const jcSpeed=(nth:number)=>Math.min(2.2,1+jcStep(nth)*.12);
export const isBoss=(nth:number)=>nth%jcReel===jcReel-1;
export const jcMs=(kind:JcKind,speed:number)=>Math.max(jcGames[kind].least,Math.round(jcGames[kind].ms/speed));
/** What the next cut announces: a boss, a speed-up, or nothing. */
export const jcNotice=(nth:number,calm:boolean):'boss'|'faster'|''=>isBoss(nth)?'boss':!calm&&nth>0&&jcStep(nth)>jcStep(nth-1)?'faster':'';

/* ---------- Dealing ---------- */
const apart=(a:Movie,b:Movie)=>a.title!==b.title&&!sameFranchise(a.title,b.title);
export const jcClueMax=135;
const bossClues=(m:Movie)=>{const c=m.clues.map(x=>x.replace(/\.\.$/,'.'));return c.length===3&&c.every(x=>x.length<=jcClueMax&&!/Title hint:/.test(x)&&!clueLeaks(m,x))?c:null;};
const vowels='AEIOU',others='BCDFGHJKLMNPRSTVWY';
/** Titles short enough for a cinema sign, with nothing on them but letters and spaces. */
const signable=(t:string)=>t.length>=4&&t.length<=15&&/^[A-Za-z ]+$/.test(t)&&t.split(' ').every(w=>w.length<=9);

export type JcDeal={pool:PracticePool;seed:string;calm:boolean;only?:JcKind};
/** `ids` must all have posters and come in a stable order. `only` rehearses a single game. */
export function buildCuts(ids:readonly number[],bank:readonly Movie[],deal:JcDeal,size=deal.calm?jcCalmCuts:jcMax):Cut[]{
 const rng=seededRng(`jump:${deal.pool}:${deal.seed}:${deal.calm?1:0}${deal.only?`:${deal.only}`:''}`),seen=new Set<string>();
 const pool=ids.filter(i=>!seen.has(bank[i].title)&&!!seen.add(bank[i].title)),names=new Set(pool.map(i=>bank[i].title.toUpperCase()));
 const recent:number[]=[],spend=(...x:number[])=>{recent.push(...x);if(recent.length>40)recent.splice(0,recent.length-40);};
 const draw=(ok:(i:number)=>boolean=()=>true)=>{const s=shuffle(pool.filter(ok),rng);return s.find(i=>!recent.includes(i))??s[0];};
 /** `n` titles from the same side of the bank that nobody could mix up. The nearest years first when it should be hard. */
 const mates=(id:number,n:number,ok:(i:number)=>boolean=()=>true)=>{
  const m=bank[id],out:number[]=[];
  for(const i of shuffle(pool.filter(i=>i!==id&&bank[i].region===m.region&&ok(i)),rng))if(out.length<n&&apart(bank[i],m)&&out.every(o=>apart(bank[o],bank[i])))out.push(i);
  return out;
 };
 const line=(i:number)=>`${bank[i].title}, ${bank[i].year}`;
 const make=(kind:JcKind,hard:0|1|2):Partial<Cut>=>{
  const dice=Array.from({length:16},()=>rng());
  switch(kind){
   case 'older':{
    const a=draw(),m=bank[a],near=[[9,40],[5,16],[3,9]][hard],gap=(i:number)=>Math.abs(bank[i].year-m.year);
    let b=mates(a,1,i=>gap(i)>=near[0]&&gap(i)<=near[1])[0];
    if(b===undefined)b=mates(a,1,i=>gap(i)>=3)[0];
    if(b===undefined)return {dice};
    const pair=shuffle([a,b],rng),answer=bank[pair[0]].year<bank[pair[1]].year?0:1;
    return {dice,ids:pair,answer,why:`${line(pair[answer])} came before ${line(pair[1-answer])}`};
   }
   case 'name':{const a=draw(),list=shuffle([a,...mates(a,2)],rng);return {dice,ids:[a],options:list.map(i=>bank[i].title),answer:list.indexOf(a),why:`It was ${line(a)}`};}
   case 'find':{const a=draw(),list=shuffle([a,...mates(a,[3,3,5][hard])],rng);return {dice,ids:list,answer:list.indexOf(a),why:`You were after ${line(a)}`};}
   case 'flip':{const a=draw(),list=shuffle([a,...mates(a,[3,5,7][hard])],rng);return {dice,ids:list,answer:list.indexOf(a),why:`${bank[a].title} was upside down`};}
   case 'fill':{
    const a=draw(i=>signable(bank[i].title))??draw(),t=bank[a].title.toUpperCase(),spots=[...t].flatMap((c,i)=>i>0&&t[i-1]!==' '&&/[A-Z]/.test(c)?[i]:[]);
    const at=spots[Math.floor(rng()*spots.length)],real=t[at],set=vowels.includes(real)?vowels:others;
    // A wrong letter never spells another title from the bank.
    const wrong=shuffle([...set].filter(c=>c!==real&&!names.has(t.slice(0,at)+c+t.slice(at+1))),rng).slice(0,2),options=shuffle([real,...wrong],rng);
    return {dice,ids:[a],options:[...options,t.slice(0,at)+'_'+t.slice(at+1)],answer:options.indexOf(real),why:`It spells ${line(a)}`};
   }
   case 'boss':{
    const a=draw(i=>!!bossClues(bank[i])),clues=bossClues(bank[a])??[],wrong=mates(a,3,i=>clues.every(c=>cleanCap(bank[i],bank[a],c))),list=shuffle([a,...wrong],rng);
    return {dice,ids:list,clues,answer:list.indexOf(a),why:`All three clues were ${line(a)}`};
   }
   case 'clap':case 'pop':case 'hush':case 'dodge':case 'catch':case 'still':return {dice,ids:[],answer:0,why:{clap:'The clap missed its mark',pop:'Some kernels never popped',hush:'Somebody stayed on their phone',dodge:'You got spoiled',catch:'Popcorn on the floor',still:'You touched it'}[kind]};
   default:{const a=draw();return {dice,ids:[a],answer:0,why:`The poster was ${line(a)}`};}
  }
 };
 const bag=deal.calm?jcKinds.filter(k=>!jcGames[k].beat):jcKinds,out:Cut[]=[];
 let left:JcKind[]=[];
 while(out.length<size){
  const nth=out.length,hard=Math.min(2,Math.floor(nth/jcReel)) as 0|1|2,speed=deal.calm?1:jcSpeed(nth);
  let kind:JcKind=deal.only??'boss';
  if(!deal.only&&!isBoss(nth)){
   if(!left.length){left=shuffle(bag,rng);const last=out.findLast(c=>c.kind!=='boss')?.kind;if(left[0]===last)left.push(left.shift()!);}
   kind=left.shift()!;
  }
  const c=make(kind,hard);spend(...c.ids??[]);
  // A pool without a fair pair for this kind shows a poster to wipe instead.
  if(!c.ids)Object.assign(c,make(kind='wipe',hard));
  out.push({kind,nth,hard,speed,ms:jcMs(kind,speed),ids:[],answer:0,options:[],clues:[],dice:[],why:'',...c});
 }
 return out;
}

/* ---------- The little rules inside the games ---------- */
/** The clap needle: where it is (0 to 1) after `ms`, and the green part of the dial. */
export const clapAt=(c:Pick<Cut,'speed'|'hard'>,ms:number)=>{const p=Math.max(0,ms)/(1500/Math.min(1.7,c.speed))%2;return p<1?p:2-p;};
export const clapZone=(c:Pick<Cut,'hard'|'dice'>):[number,number]=>{const w=[.26,.2,.16][c.hard],from=.34+c.dice[0]*(.94-w-.34);return [from,from+w];};
export const clapHit=(c:Cut,ms:number)=>{const x=clapAt(c,ms),[a,b]=clapZone(c);return x>=a-.015&&x<=b+.015;};
/** The lens: where it starts and where the picture is sharp, 0 to 100. Never close to each other. */
export const focusSpot=(c:Pick<Cut,'dice'>)=>{const at=18+Math.round(c.dice[0]*64);return {at,from:at>50?4:96};};
export const focusGive=(hard:number)=>[7,5.5,4.5][hard];
export const kernels=(c:Pick<Cut,'hard'|'dice'>)=>[5,7,9][c.hard];
export const phones=(c:Pick<Cut,'hard'>)=>[3,4,5][c.hard];
export const crankTurns=(hard:number)=>[2,2.5,3][hard];
export const jcSeats=12;
/** Which seats light up, and when, as a share of the time. The last one always leaves enough time to reach it. */
export const litSeats=(c:Pick<Cut,'hard'|'dice'>)=>shuffle(Array.from({length:jcSeats},(_,i)=>i),seededRng(`seats:${c.dice[0]}`)).slice(0,phones(c)).map((seat,i)=>({seat,at:i*.11}));
/** Three lanes of things falling. `good` ones are popcorn to catch, the rest are spoilers to dodge. Times are shares of the cut. */
export type Drop={lane:0|1|2;from:number;land:number};
export function drops(c:Pick<Cut,'kind'|'hard'|'dice'>):Drop[]{
 const n=c.kind==='catch'?3:[4,5,6][c.hard],fall=c.kind==='catch'?.46:.42,out:Drop[]=[];
 for(let i=0;i<n;i++){
  const land=.44+i*(.5/Math.max(1,n-1));
  let lane=Math.min(2,Math.floor(c.dice[i]*3)) as 0|1|2;
  // Popcorn is never more than one lane from the last piece, and spoilers never come down the same lane three times running.
  if(c.kind==='catch'&&i&&Math.abs(lane-out[i-1].lane)>1)lane=1;
  if(c.kind==='dodge'&&i>1&&out[i-1].lane===lane&&out[i-2].lane===lane)lane=(lane+1)%3 as 0|1|2;
  out.push({lane,from:land-fall,land});
 }
 return out;
}
/** A six-piece poster with two pieces in each other's place. */
export const fixOrder=(c:Pick<Cut,'dice'>)=>{const a=Math.floor(c.dice[0]*6),b=(a+1+Math.floor(c.dice[1]*5))%6,o=[0,1,2,3,4,5];[o[a],o[b]]=[o[b],o[a]];return o;};

/* ---------- The run ---------- */
export type JcRun={deal:JcDeal;cuts:Cut[];marks:boolean[];lives:number;over:boolean};
export const startJc=(deal:JcDeal,cuts:Cut[]):JcRun=>({deal,cuts,marks:[],lives:jcLives,over:false});
/** Beating a boss gives a life back. */
export function markCut(r:JcRun,hit:boolean):JcRun{
 if(r.over)return r;
 const at=r.marks.length,marks=[...r.marks,hit],lives=hit?Math.min(jcLives,r.lives+(r.cuts[at].kind==='boss'?1:0)):r.lives-1;
 return {...r,marks,lives,over:lives<=0||marks.length>=r.cuts.length};
}
export const jcScore=(r:Pick<JcRun,'marks'>)=>r.marks.filter(Boolean).length;
export const jcStreak=(r:Pick<JcRun,'marks'>)=>{let best=0,now=0;for(const m of r.marks){now=m?now+1:0;best=Math.max(best,now);}return best;};
export const jcBosses=(r:Pick<JcRun,'marks'|'cuts'>)=>r.marks.filter((m,i)=>m&&r.cuts[i].kind==='boss').length;
export const bloopers=(r:Pick<JcRun,'marks'|'cuts'>)=>r.marks.flatMap((m,i)=>m?[]:[r.cuts[i]]);
const bands=[[0,'Rough first take.'],[5,'Warming up.'],[9,'You can direct.'],[16,'Quick hands.'],[25,'Built different.'],[36,'Are you even blinking?'],[50,'Certified machine.']] as const;
export const jcBand=(score:number)=>[...bands].reverse().find(([n])=>score>=n)![1];

/* ---------- Saves, links and sharing ---------- */
type BestKey=PracticePool|`${PracticePool}-calm`;
export type JcSave={pool:PracticePool;calm:boolean|null;bests:Partial<Record<BestKey,number>>;met:JcKind[]};
const keyFor=(pool:PracticePool,calm:boolean):BestKey=>calm?`${pool}-calm`:pool;
export const jcBest=(s:Pick<JcSave,'bests'>,pool:PracticePool,calm:boolean)=>s.bests[keyFor(pool,calm)]??0;
export function parseJcSave(raw:string|null|undefined):JcSave{
 const out:JcSave={pool:'mixed',calm:null,bests:{},met:[]};
 try{
  const d=JSON.parse(raw||'{}');
  if(practicePools.some(p=>p.value===d.pool))out.pool=d.pool;
  if(typeof d.calm==='boolean')out.calm=d.calm;
  if(Array.isArray(d.met))out.met=(Object.keys(jcGames) as JcKind[]).filter(k=>d.met.includes(k));
  for(const {value} of practicePools)for(const calm of [false,true]){const k=keyFor(value,calm),n=d.bests?.[k];if(typeof n==='number'&&Number.isFinite(n)&&n>0)out.bests[k]=Math.min(jcMax,Math.floor(n));}
 }catch{}
 return out;
}
/** Books a finished run: the best, if it is one, and every game that turned up. A rehearsal never counts. */
export function bookJc(s:JcSave,r:JcRun):{save:JcSave;isBest:boolean}{
 const n=jcScore(r),k=keyFor(r.deal.pool,r.deal.calm),isBest=!r.deal.only&&n>(s.bests[k]??0),met=new Set([...s.met,...r.cuts.slice(0,r.marks.length).map(c=>c.kind)]);
 return {save:{...s,bests:isBest?{...s.bests,[k]:n}:s.bests,met:(Object.keys(jcGames) as JcKind[]).filter(x=>met.has(x))},isBest};
}
export type JcDare={pool:PracticePool;seed:string;target:number;calm:boolean};
export function parseJcDare(raw:string|null|undefined):JcDare|null{
 const m=/^(mixed|indian|hollywood|tv)\.([a-z0-9]{1,24})\.(\d{1,3})(\.calm)?$/.exec(raw??'');
 return m?{pool:m[1] as PracticePool,seed:m[2],target:Math.min(jcMax,Number(m[3])),calm:!!m[4]}:null;
}
export const jcDareUrl=(r:JcRun)=>`${jcUrl}${r.deal.pool}.${r.deal.seed}.${jcScore(r)}${r.deal.calm?'.calm':''}`;
/** Spoiler-free: the colour of every cut, never which titles were in them. */
export const jcShareText=(r:JcRun)=>{
 const row=r.marks.map((m,i)=>!m?'🟥':r.cuts[i].kind==='boss'?'👑':'🟩'),n=jcScore(r);
 return `Three Clues · Jump Cut 🎬\n${n} clean ${n===1?'cut':'cuts'}. ${jcBand(n)}\n${row.length>36?`${row.slice(0,36).join('')} +${row.length-36}`:row.join('')}\nSame cuts, your turn: ${jcDareUrl(r)}`;
};
export function jcCardData(r:JcRun,isBest:boolean):ShareCardData{
 const n=jcScore(r);
 return {kind:'jump',mode:'JUMP CUT',subtitle:`${r.deal.calm?'No clock · ':''}${practicePools.find(p=>p.value===r.deal.pool)?.label??''}`,score:n,scoreLabel:n===1?'CLEAN CUT':'CLEAN CUTS',
  cells:r.marks.length?r.marks.map((m,i)=>!m?'miss':r.cuts[i].kind==='boss'?'mid':'hi'):['miss'],
  stats:[{label:'IN A ROW',value:String(jcStreak(r))},{label:'BOSSES',value:String(jcBosses(r))},r.deal.calm?{label:'CUTS',value:`${r.marks.length}/${r.cuts.length}`}:{label:'TOP SPEED',value:`×${(r.cuts[Math.max(0,r.marks.length-1)]?.speed??1).toFixed(1)}`}],
  badge:isBest&&n>0?'NEW BEST':undefined,gridTitle:'CUT BY CUT',legend:[['hi','CLEAN'],['mid','BOSS'],['miss','BLOOPER']],tagline:'Same cuts. Your turn.'};
}
