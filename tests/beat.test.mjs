import assert from 'node:assert/strict';
import {movies} from '../lib/game.ts';
import {poolIndices,practicePools} from '../lib/practice.ts';
import {channelOfEvent} from '../lib/channels.ts';
import {gameOf,rightIn} from '../lib/diary.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {parseChallenge} from '../lib/rewind.ts';
import {accuracy,bdBest,bdCallFrom,bdCardData,bdChallengeUrl,bdClueMax,bdFirstNote,bdGood,bdLanes,bdLastNote,bdMult,bdOver,bdPhrase,bdShareText,bdSolved,bdTitles,bdTrack,bdTracks,bdVerdict,beatTime,buildBeatDeck,callDrop,chartFor,hitNote,judge,layerFill,missNote,parseBdSave,saveBdBest,startBeat,strayTap,syncAfter} from '../lib/beat.ts';

// Every pool deals a full set, the same one for the same seed, with the answer on one of four pads and clues short enough to read in time.
for(const {value:pool} of practicePools){
 const ids=poolIndices(pool,'all');
 for(let s=0;s<15;s++){
  const deck=buildBeatDeck(ids,movies,`s${s}`);
  assert.equal(deck.length,bdTitles,pool);assert.deepEqual(deck,buildBeatDeck(ids,movies,`s${s}`));
  assert.equal(new Set(deck.map(d=>movies[d.id].title)).size,bdTitles);
  for(const d of deck){assert.equal(d.options.length,bdLanes);assert.ok(d.options.includes(d.id));assert.equal(d.clues.length,3);assert.ok(d.clues.every(c=>c&&c.length<=bdClueMax&&!/Title hint/.test(c)));}
 }
}

// Time runs forward, swing only moves the off-beats, and a whole beat is always on the grid.
for(const t of bdTracks){
 for(let b=0;b<32;b+=.25)assert.ok(beatTime(t,b+.25)>beatTime(t,b));
 for(const b of [0,1,16,40])assert.ok(Math.abs(beatTime(t,b)-b*60/t.bpm)<1e-9);
 assert.ok(Math.abs(beatTime(t,4.5)-(4+t.swing)*60/t.bpm)<1e-9);
 // Time to read the clue before the first note, and the drop never overlaps a late last note.
 assert.ok(beatTime(t,bdFirstNote)>1.6,t.id);assert.ok(beatTime(t,bdCallFrom)-beatTime(t,bdLastNote)>bdGood,t.id);
 assert.ok(beatTime(t,bdPhrase)-beatTime(t,bdCallFrom)>=1,`${t.id} leaves a second to pick`);
}

// Charts: in order, inside the phrase, playable by two hands, and the same for a friend.
let last=0;
for(const t of bdTracks){
 let notes=0;
 for(let s=0;s<30;s++)for(let pos=0;pos<bdTitles;pos++)for(let clue=0;clue<3;clue++){
  const c=chartFor(t,`s${s}`,pos,clue);notes+=c.length;assert.deepEqual(c,chartFor(t,`s${s}`,pos,clue));
  assert.ok(c.length>=6);assert.equal(new Set(c.map(n=>`${n.beat}:${n.lane}`)).size,c.length,'two notes on one spot');
  for(const [i,n] of c.entries()){
   assert.ok(n.beat>=bdFirstNote&&n.beat<=bdLastNote&&Number.isInteger(n.lane)&&n.lane>=0&&n.lane<bdLanes);
   if(i)assert.ok(n.beat>=c[i-1].beat);
   assert.ok(c.filter(x=>x.beat===n.beat).length<=2);
   // Notes in one lane never sit so close that one tap could count for both.
   for(const o of c)if(o!==n&&o.lane===n.lane)assert.ok(Math.abs(beatTime(t,o.beat)-beatTime(t,n.beat))>bdGood,`${t.id} lane ${n.lane}`);
  }
 }
 const perSecond=notes/(30*bdTitles*3)/beatTime(t,bdPhrase);assert.ok(perSecond>last,`${t.id} is busier than the track before it`);last=perSecond;
}

// Judging
assert.deepEqual([0,.05,-.05,.1,-.13,.14,-.2].map(judge),['perfect','perfect','perfect','good','good',null,null]);
let sync=0;for(let i=0;i<60;i++)sync=syncAfter(sync,.18-sync);
assert.ok(Math.abs(sync-.18)<.01,'sync settles on slow headphones');
for(let i=0;i<200;i++)sync=syncAfter(sync,.25);assert.ok(sync<=.26);
for(let i=0;i<200;i++)sync=syncAfter(sync,-.25);assert.ok(sync>=-.08);
assert.equal(syncAfter(.1,.9),.1,'a tap nowhere near a note says nothing about lag');

// Scoring: combo builds layers, a miss ends it, a wrong call crosses out the poster, and the clue sets the price.
assert.deepEqual([0,7,8,19,20,35,36,99].map(bdMult),[1,1,2,2,3,3,4,4]);
assert.deepEqual([0,4,8,14,36].map(layerFill),[0,.5,0,.5,1]);
const deck=buildBeatDeck(poolIndices('mixed','all'),movies,'score'),wrongOf=r=>r.deck[r.pos].options.find(o=>o!==r.deck[r.pos].id&&!r.out.includes(o));
let r=startBeat('neon','mixed','score',deck);
for(let i=0;i<8;i++)r=hitNote(r,i%2?'good':'perfect');
assert.equal(r.combo,8);assert.equal(r.points,20*4+10*3+10*2);
assert.equal(strayTap(r).combo,4);assert.equal(strayTap(strayTap(strayTap(r))).combo,0);
const missed=missNote(r);assert.deepEqual([missed.combo,missed.bestCombo,missed.missed,missed.points],[0,8,1,r.points]);
const solved=callDrop(r,deck[0].id);assert.deepEqual([solved.pos,solved.clue,solved.points-r.points,solved.combo],[1,0,600,12]);assert.deepEqual(solved.log,[{id:deck[0].id,clue:1,gain:600}]);
const held=callDrop(r,null);assert.deepEqual([held.clue,held.combo,held.out.length],[1,8,0],'letting the drop go keeps the combo');
const w=wrongOf(r),off=callDrop(r,w);assert.deepEqual([off.clue,off.combo,off.out],[1,0,[w]]);
assert.equal(callDrop(off,w),off,'a crossed-out poster cannot be called');assert.equal(callDrop(off,-5),off);
let lost=off;while(lost.pos===0)lost=callDrop(lost,null);assert.deepEqual(lost.log,[{id:deck[0].id,clue:0,gain:0}]);assert.equal(lost.out.length,0);
while(!bdOver(lost))lost=callDrop(lost,lost.deck[lost.pos].id);
assert.equal(lost.log.length,bdTitles);assert.equal(bdSolved(lost),bdTitles-1);
for(const same of [callDrop(lost,null),hitNote(lost,'good'),missNote(lost)])assert.equal(same,lost,'nothing counts after the last title');
assert.equal(accuracy({perfect:0,good:0,missed:0}),0);assert.equal(accuracy({perfect:3,good:4,missed:1}),75);
let quiet=startBeat('neon','mixed','score',deck,true);while(!bdOver(quiet))quiet=callDrop(quiet,quiet.deck[quiet.pos].id);
assert.equal(quiet.points,300*(1+2+3+3+4*4),'no rhythm: right calls build the music');
assert.ok(bdVerdict(lost)&&bdVerdict(quiet)!==bdVerdict(startBeat('late','mixed','x',deck)));

// Saves, links, cards and XP
const save=parseBdSave(JSON.stringify({bests:{'neon-mixed':900.7,'late-tv':-4,hack:9},sync:9,muted:true,track:'chase'}));
assert.deepEqual(save,{bests:{'neon-mixed':900},sync:.26,muted:true,track:'chase'});
for(const bad of [null,'','nope','[]','{"bests":4,"track":"constructor"}'])assert.deepEqual(parseBdSave(bad),{bests:{},sync:0,muted:false,track:'neon'});
assert.equal(saveBdBest(save.bests,{...lost,points:900}).isBest,false);assert.equal(bdBest(saveBdBest(save.bests,{...quiet}).bests,quiet),quiet.points);
const url=new URL(bdChallengeUrl(lost));
assert.deepEqual(parseChallenge(url.searchParams.get('beat')),{pool:'mixed',seed:'score',target:lost.points});assert.equal(url.searchParams.get('track'),'neon');
assert.equal(new URL(bdChallengeUrl(quiet)).searchParams.get('still'),'1');
for(const x of [lost,quiet]){const text=bdShareText(x)+JSON.stringify(bdCardData(x,true));for(const d of deck)assert.ok(!text.includes(movies[d.id].title),'no spoilers');assert.ok(bdCardData(x,true).stats.length<=3);}
const event={kind:'beat',id:'beat:1765848000000',at:1,solves:8,accuracy:100};
assert.equal(xpForEvent(event),94);assert.equal(xpForEvent({...event,solves:0,accuracy:0}),5);
assert.equal(channelOfEvent(event.id),'beat');assert.equal(gameOf(event),'beat');assert.equal(rightIn(event),8);
assert.ok(applyEvent(emptyProgression(),event));assert.equal(bdTrack('late').name,'Late Credits');
console.log('beat: ok');
