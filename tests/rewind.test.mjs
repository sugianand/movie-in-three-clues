import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies,activeMovieIds} from '../lib/game.ts';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {poolIndices} from '../lib/practice.ts';
import {drawShareCard} from '../lib/share-card.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {buildReel,challengeUrl,dailySeed,dealNext,liveStreak,newSeed,parseChallenge,parseRewindSave,placeCard,placedCount,replayDaily,rewindCardData,rewindDailyCards,rewindDay,rewindNumber,rewindPoints,rewindShareText,saveDailyMarks,saveEndless,seededRng,slotFits,startRun,trueSlot,untilNextReel} from '../lib/rewind.ts';

// Seeds: same seed, same numbers; different seed, different numbers.
const a=seededRng('x'),b=seededRng('x'),c=seededRng('y');
const seq=r=>Array.from({length:50},r),sa=seq(a);
assert.deepEqual(sa,seq(b));assert.notDeepEqual(sa,seq(c));assert.ok(sa.every(n=>n>=0&&n<1));

// Placement: edges, middles, and same-year posters on either side.
const line=[1990,2000,2000,2010].map(year=>({year}));
assert.ok(slotFits(line,0,1980));assert.ok(!slotFits(line,0,1991));assert.ok(slotFits(line,1,1995));
for(const s of [1,2,3])assert.ok(slotFits(line,s,2000),`2000 fits slot ${s}`);
assert.ok(!slotFits(line,4,2000));assert.ok(slotFits(line,4,2010));assert.ok(!slotFits(line,5,2020));assert.ok(!slotFits(line,-1,1900));
for(const y of [1980,1990,2000,2005,2010,2024])assert.ok(slotFits(line,trueSlot(line,y),y));
assert.deepEqual([1,2,3,6,40].map(rewindPoints),[100,120,140,200,200]);

// Real posters: every pool deals a full, unique, deterministic reel that opens with well-spaced years.
const posters=posterMap(buildPosterIndex(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)))),movies,activeMovieIds);
const yearOf=id=>movies[id].year;
for(const pool of ['mixed','indian','hollywood','tv']){
 const ids=poolIndices(pool,'all',i=>posters.has(i));assert.ok(ids.length>50,pool);
 const reel=buildReel(ids,yearOf,'seed');
 assert.equal(new Set(reel).size,ids.length);assert.deepEqual(reel,buildReel(ids,yearOf,'seed'));assert.notDeepEqual(reel,buildReel(ids,yearOf,'other'));
 assert.ok(Math.abs(yearOf(reel[0])-yearOf(reel[1]))>=5,`${pool} starts easy`);
}
const mixed=poolIndices('mixed','all',i=>posters.has(i)),deal=day=>buildReel(mixed,yearOf,dailySeed(day),rewindDailyCards+1);
assert.equal(deal('2026-12-15').length,rewindDailyCards+1);assert.notDeepEqual(deal('2026-12-15'),deal('2026-12-16'));

// A perfect daily, then one that is all misses: the timeline always stays in order.
const play=(run,hits)=>{let i=0;while(run.state!=='over'){const y=yearOf(run.deck[run.pos]),right=trueSlot(run.line,y),bad=Array.from({length:run.line.length+1},(_,s)=>s).find(s=>!slotFits(run.line,s,y));run=placeCard(run,hits(i++)?right:bad,yearOf);assert.deepEqual(run.line.map(x=>x.year),run.line.map(x=>x.year).sort((p,q)=>p-q));assert.equal(placeCard(run,0,yearOf),run,'one go per poster');run=dealNext(run);}return run;};
const deck=deal('2026-12-15'),perfect=play(startRun('daily','mixed','s',deck,yearOf),()=>true);
assert.equal(perfect.points,100+120+140+160+180+200*5);assert.equal(perfect.bestStreak,10);assert.equal(perfect.line.length,11);
const flop=play(startRun('daily','mixed','s',deck,yearOf),()=>false);assert.equal(flop.points,0);assert.equal(flop.marks.length,10);assert.equal(flop.hearts,3,'daily never costs hearts');
const endless=play(startRun('endless','mixed','s',buildReel(mixed,yearOf,'s'),yearOf),i=>i%2===0);
assert.equal(endless.hearts,0);assert.equal(endless.marks.length,6);assert.equal(placedCount(endless.marks),3);
assert.equal(startRun('endless','mixed','s',[],yearOf).state,'over');

// Refreshing mid-daily restores the same score, line and next poster.
for(const marks of [[],[true,false,true],perfect.marks,flop.marks]){
 const r=replayDaily('s',deck,marks,yearOf);assert.deepEqual(r.marks,marks);assert.equal(r.state,marks.length===10?'over':'placing');assert.equal(r.line.length,Math.min(11,marks.length+1));
}
assert.equal(replayDaily('s',deck,perfect.marks,yearOf).points,perfect.points);

// Days, streaks and saves.
assert.equal(rewindNumber('2026-12-15'),1);assert.equal(rewindNumber('2027-01-01'),18);assert.equal(rewindDay(Date.UTC(2026,11,15,23,59)),'2026-12-15');
assert.equal(untilNextReel(Date.UTC(2026,11,15,22,30)),'1h 30m');assert.equal(untilNextReel(Date.UTC(2026,11,15,23,59,30)),'1m');
let save=parseRewindSave(null);
save=saveDailyMarks(save,'2026-12-15',[true],false);assert.equal(save.streak.days,0);
save=saveDailyMarks(save,'2026-12-15',perfect.marks,true);save=saveDailyMarks(save,'2026-12-15',perfect.marks,true);assert.equal(save.streak.days,1,'counted once');
save=saveDailyMarks(save,'2026-12-16',perfect.marks,true);assert.equal(save.streak.days,2);assert.equal(liveStreak(save.streak,'2026-12-17'),2);assert.equal(liveStreak(save.streak,'2026-12-18'),0);
assert.equal(saveDailyMarks(save,'2026-12-20',perfect.marks,true).streak.days,1);
assert.deepEqual(parseRewindSave(JSON.stringify(save)),save);
for(const bad of ['nope','null','[]','{"bests":{"mixed":-4,"x":9},"daily":{"day":"soon","marks":[1]},"streak":7}'])assert.deepEqual(parseRewindSave(bad),{bests:{},streak:{days:0,last:''}});
const first=saveEndless(save,'tv',500);assert.ok(first.isBest);assert.ok(!saveEndless(first.save,'tv',500).isBest);assert.ok(!saveEndless(save,'tv',0).isBest);

// Challenge links survive a round trip and reject junk.
const dare={pool:'hollywood',seed:newSeed(),target:1240};
assert.deepEqual(parseChallenge(new URL(challengeUrl(dare)).searchParams.get('rewind')),dare);
for(const bad of [null,'','1','mixed','mixed.abcd','cats.abcd.10','mixed.ABCD.10','mixed.abcd.-1','mixed.abcd.12345678','mixed.<b>x.1'])assert.equal(parseChallenge(bad),null,String(bad));

// Sharing never names a title on the timeline.
const texts=[],grad={addColorStop(){}},ctx=new Proxy({},{get:(_,k)=>k==='measureText'?s=>({width:String(s).length*18}):/Gradient/.test(String(k))?()=>grad:k==='fillText'?s=>texts.push(s):()=>{},set:()=>true});
for(const run of [perfect,endless]){
 const text=rewindShareText(run,'2026-12-15');drawShareCard(ctx,rewindCardData(run,'2026-12-15',true));
 for(const card of run.line)assert.ok(!text.includes(movies[card.id].title)&&!texts.includes(movies[card.id].title));
 assert.ok(text.includes(String(run.points)));
}
assert.ok(texts.includes('POSTER BY POSTER')&&texts.includes('RIGHT SPOT')&&!texts.includes('CLUE 1'));

// XP is paid once per reel.
const event={kind:'rewind',id:'rw:2026-12-15',at:Date.UTC(2026,11,15,12),placed:10,daily:true,perfect:true};
assert.equal(xpForEvent(event),10+120+40+50);
const once=applyEvent(emptyProgression(),event);assert.ok(once.award.xp>=220);assert.ok(applyEvent(once.state,event).award.duplicate);
console.log('PASS: Rewind deals, placement, scoring, saves, streaks, challenge links, sharing and XP.');
