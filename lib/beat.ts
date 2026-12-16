// Beat Drop: a rhythm game with a movie question inside every phrase. Notes fall on four lanes, each lane's pad is a poster,
// and on the drop you call the poster the clue describes. 300, 200 or 100 by clue, the same as a match.
// Pure rules only (no DOM, no clock, no sound). A seed always deals the same titles and the same notes.
import {buildFaceoffDeck,type FoRound} from './faceoff.ts';
import type {Movie} from './movie-bank.ts';
import {practicePools,shareSquare,type PracticePool} from './practice.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export const bdStorageKey='three-clues-beat-v1';
export const bdUrl='https://movie-in-three-clues.vercel.app/?beat=';
export const bdLanes=4,bdTitles=8;
export const bdPoints=[300,200,100] as const;
/** The clue, the four posters and the notes all have to be read at once, so only titles with short clues are dealt. */
export const bdClueMax=110;

/* ---------- The tracks ---------- */
export type BdTrackId='late'|'neon'|'dhol'|'chase';
/** `swing` is where the off-beat lands inside a beat: .5 is straight, .667 is a full shuffle. `bars` are the note rhythms in beats, easiest first. `doubles` is the chance of two lanes at once. */
export type BdTrack={id:BdTrackId;name:string;style:string;level:string;bpm:number;swing:number;bars:readonly (readonly number[])[];doubles:number};
export const bdTracks:readonly BdTrack[]=[
 {id:'late',name:'Late Credits',style:'Lo-fi',level:'Easy',bpm:84,swing:.6,doubles:0,bars:[[0,2],[0,1,2],[0,2,3],[0,1,2,3]]},
 {id:'neon',name:'Neon Rain',style:'Synthwave',level:'Medium',bpm:104,swing:.5,doubles:.06,bars:[[0,1,2],[0,1,2,3],[0,1,1.5,2],[0,1.5,2,3],[0,.5,1,2,3]]},
 {id:'dhol',name:'Dhol Drop',style:'Bhangra',level:'Hard',bpm:116,swing:.66,doubles:.1,bars:[[0,1,2,3],[0,1,1.5,2],[0,.5,1,2,3],[0,1.5,2,2.5,3],[0,.5,1,1.5,2,3]]},
 {id:'chase',name:'Final Chase',style:'Drum and bass',level:'Brutal',bpm:138,swing:.5,doubles:.18,bars:[[0,1,2,3],[0,.5,1,2,3],[0,1,1.5,2,2.5],[0,.5,1,1.5,2,3],[0,.5,1,2,2.5,3]]},
];
export const bdTrack=(id:BdTrackId)=>bdTracks.find(t=>t.id===id)??bdTracks[1];
export const isBdTrack=(v:unknown):v is BdTrackId=>bdTracks.some(t=>t.id===v);

/* ---------- Time ---------- */
/** A phrase is four bars: one to read the clue, two and a half to play, a breath, then the drop on the next downbeat. */
export const bdPhrase=16,bdFirstNote=4,bdLastNote=13;
/** From here on a tap picks a poster instead of playing a note. It can be changed until the drop. */
export const bdCallFrom=13.5;
export const bdPerfect=.06,bdGood=.135;
/** Seconds from the start of the track to `beat`, swing included. */
export function beatTime(t:Pick<BdTrack,'bpm'|'swing'>,beat:number):number{
 const whole=Math.floor(beat),f=beat-whole;
 return (whole+(f<.5?f*2*t.swing:t.swing+(f-.5)*2*(1-t.swing)))*60/t.bpm;
}
export type BdHit='perfect'|'good';
export const judge=(offset:number):BdHit|null=>Math.abs(offset)<=bdPerfect?'perfect':Math.abs(offset)<=bdGood?'good':null;
/**
 * Headphones and screens all lag a little. Each tap near a note nudges the player's own sync towards it, so the game
 * settles on how they hear it. Never by much at once, and never past what a slow pair of earbuds could explain.
 */
export const syncAfter=(sync:number,offset:number)=>Math.abs(offset)>.3?sync:Math.max(-.08,Math.min(.26,sync+offset*.12));

/* ---------- The notes ---------- */
export type BdNote={beat:number;lane:number};
/** The notes of one phrase, in order. Later titles draw from the busier bars. */
export function chartFor(t:BdTrack,seed:string,pos:number,clue:number):BdNote[]{
 const rng=seededRng(`beat:${t.id}:${seed}:${pos}:${clue}`),out:BdNote[]=[];
 const top=Math.min(t.bars.length,2+Math.ceil(pos*(t.bars.length-2)/(bdTitles-2))),low=Math.min(top-2,Math.floor(pos/4));
 let lane=Math.floor(rng()*bdLanes),same=0;
 const step=()=>{
  let next=lane;
  // Mostly a step to a neighbour, sometimes a jump, and never three in a row on one lane.
  const r=rng();next=r<.2?lane:r<.75?lane+(rng()<.5?-1:1):Math.floor(rng()*bdLanes);
  if(next<0)next=1;if(next>=bdLanes)next=bdLanes-2;
  same=next===lane?same+1:0;if(same>1){next=(lane+1+Math.floor(rng()*(bdLanes-1)))%bdLanes;same=0;}
  lane=next;return lane;
 };
 for(let bar=bdFirstNote;bar<bdPhrase;bar+=4){
  const rhythm=bar+4>bdLastNote+1?[0,1]:t.bars[low+Math.floor(rng()*(top-low))];
  for(const b of rhythm){
   const l=step();out.push({beat:bar+b,lane:l});
   if(Number.isInteger(b)&&pos>1&&rng()<t.doubles)out.push({beat:bar+b,lane:(l+2)%bdLanes});
  }
 }
 return out;
}

/* ---------- The run ---------- */
/** `clue` is 1 to 3, or 0 for a title that got away. */
export type BdResult={id:number;clue:number;gain:number};
export type BdRun={
 track:BdTrackId;pool:PracticePool;seed:string;still:boolean;deck:FoRound[];
 pos:number;clue:0|1|2;out:number[];log:BdResult[];
 points:number;combo:number;bestCombo:number;perfect:number;good:number;missed:number;
};
export const buildBeatDeck=(ids:readonly number[],bank:readonly Movie[],seed:string)=>buildFaceoffDeck(ids.filter(i=>bank[i].clues.every(c=>c.replace(/\s*Title hint:.*$/,'').length<=bdClueMax)),bank,`beat:${seed}`,bdTitles);
export const startBeat=(track:BdTrackId,pool:PracticePool,seed:string,deck:FoRound[],still=false):BdRun=>({track,pool,seed,still,deck,pos:0,clue:0,out:[],log:[],points:0,combo:0,bestCombo:0,perfect:0,good:0,missed:0});
export const bdOver=(r:BdRun)=>r.pos>=r.deck.length;

/** The combo builds the song: one layer of music for each step of the multiplier. */
export const bdLayers=['Drums','Bass','Keys','Lead'] as const;
export const bdSteps=[0,8,20,36] as const;
export const bdMult=(combo:number)=>combo>=bdSteps[3]?4:combo>=bdSteps[2]?3:combo>=bdSteps[1]?2:1;
/** How far along the next layer is, 0 to 1. */
export function layerFill(combo:number):number{const m=bdMult(combo),from=bdSteps[m-1],to=bdSteps[m as 1|2|3];return m>=4?1:(combo-from)/(to-from);}

const raise=(r:BdRun,by:number)=>{const combo=r.combo+by;return {combo,bestCombo:Math.max(r.bestCombo,combo)};};
export const notePoints={perfect:20,good:10} as const;
export function hitNote(r:BdRun,h:BdHit):BdRun{
 if(bdOver(r))return r;
 const up=raise(r,1);
 return {...r,...up,points:r.points+notePoints[h]*bdMult(up.combo),[h]:r[h]+1};
}
export const missNote=(r:BdRun):BdRun=>bdOver(r)?r:{...r,combo:0,missed:r.missed+1};
/** A tap on nothing while notes are falling. Without this, mashing every lane would be the best way to play. */
export const strayTap=(r:BdRun):BdRun=>r.combo?{...r,combo:Math.max(0,r.combo-4)}:r;

/** In the no-rhythm version a right call is worth this much combo, so the music still builds. */
export const stillCombo=10,callCombo=4;
const nextTitle=(r:BdRun,res:BdResult):BdRun=>({...r,log:[...r.log,res],pos:r.pos+1,clue:0,out:[]});
/** The drop. `pick` is the poster called, or null when nobody called one: that just opens the next clue and keeps the combo. */
export function callDrop(r:BdRun,pick:number|null):BdRun{
 const round=r.deck[r.pos];
 if(!round||pick!==null&&(!round.options.includes(pick)||r.out.includes(pick)))return r;
 if(pick===round.id){
  const up=raise(r,r.still?stillCombo:callCombo),gain=bdPoints[r.clue]*bdMult(r.combo);
  return nextTitle({...r,...up,points:r.points+gain},{id:round.id,clue:r.clue+1,gain});
 }
 const next:BdRun=pick===null?r:{...r,combo:0,out:[...r.out,pick]};
 return r.clue>=2?nextTitle(next,{id:round.id,clue:0,gain:0}):{...next,clue:(r.clue+1) as 1|2};
}
export const bdSolved=(r:Pick<BdRun,'log'>)=>r.log.filter(x=>x.clue>0).length;
/** Notes hit out of notes played, as a whole percent. A good hit counts for three quarters. */
export function accuracy(r:Pick<BdRun,'perfect'|'good'|'missed'>):number{
 const n=r.perfect+r.good+r.missed;return n?Math.round((r.perfect+r.good*.75)/n*100):0;
}
export function bdVerdict(r:BdRun):string{
 const s=bdSolved(r),a=r.still?100:accuracy(r);
 if(s===r.deck.length&&a>=90)return 'Headline set. They want an encore.';
 if(s>=6&&a>=75)return 'The crowd knows your name now.';
 if(s>=6)return 'Great taste, loose timing.';
 if(a>=85&&!r.still)return 'Perfect rhythm. Watch more movies.';
 if(s>=3)return 'Solid warm-up act.';
 return 'Sound check. Run it back.';
}

/* ---------- Saved bests (this browser only), links and sharing ---------- */
export type BdBests=Partial<Record<string,number>>;
export type BdSave={bests:BdBests;sync:number;muted:boolean;track:BdTrackId};
const bestKey=(r:Pick<BdRun,'track'|'pool'|'still'>)=>r.still?`still-${r.pool}`:`${r.track}-${r.pool}`;
export const bdBest=(b:BdBests,r:Pick<BdRun,'track'|'pool'|'still'>)=>b[bestKey(r)]??0;
export function parseBdSave(raw:string|null|undefined):BdSave{
 const out:BdSave={bests:{},sync:0,muted:false,track:'neon'};
 try{
  const d=JSON.parse(raw||'{}');
  for(const {value:pool} of practicePools)for(const k of ['still',...bdTracks.map(t=>t.id)]){const n=d?.bests?.[`${k}-${pool}`];if(typeof n==='number'&&Number.isFinite(n)&&n>0)out.bests[`${k}-${pool}`]=Math.floor(n);}
  if(typeof d?.sync==='number'&&Number.isFinite(d.sync))out.sync=Math.max(-.08,Math.min(.26,d.sync));
  out.muted=d?.muted===true;if(isBdTrack(d?.track))out.track=d.track;
 }catch{}
 return out;
}
export function saveBdBest(b:BdBests,r:Pick<BdRun,'track'|'pool'|'still'|'points'>):{bests:BdBests;isBest:boolean}{
 const isBest=r.points>bdBest(b,r);return {bests:isBest?{...b,[bestKey(r)]:r.points}:b,isBest};
}
const poolLabel=(p:PracticePool)=>practicePools.find(o=>o.value===p)?.label??'';
export const bdChallengeUrl=(r:Pick<BdRun,'track'|'pool'|'seed'|'points'|'still'>)=>`${bdUrl}${r.pool}.${r.seed}.${r.points}${r.still?'&still=1':`&track=${r.track}`}`;
/** Spoiler-free: which clue each title took, never a title. */
export function bdShareText(r:BdRun){
 const squares=r.log.map(x=>shareSquare({points:x.gain,solvedOn:x.clue})).join('');
 return `Three Clues · Beat Drop 🎧\n${squares}\n${r.points} pts · ${r.still?'no rhythm':`${bdTrack(r.track).name} · ${accuracy(r)}% on beat · ${r.bestCombo} combo`}\nSame track, your turn: ${bdChallengeUrl(r)}`;
}
export function bdCardData(r:BdRun,isBest:boolean):ShareCardData{
 return {kind:'beat',mode:'BEAT DROP',subtitle:`${r.still?'No rhythm':bdTrack(r.track).name} · ${poolLabel(r.pool)}`,score:r.points,scoreLabel:'POINTS',
  cells:r.log.map(x=>x.clue===1?'c1':x.clue===2?'c2':x.clue===3?'c3':'miss'),
  stats:[{label:'TITLES',value:`${bdSolved(r)}/${r.deck.length}`},...(r.still?[]:[{label:'ON BEAT',value:`${accuracy(r)}%`}]),{label:'BEST COMBO',value:String(r.bestCombo)}],
  badge:isBest&&r.points>0?'NEW BEST':undefined,tagline:'Think you can hold the beat?'};
}
