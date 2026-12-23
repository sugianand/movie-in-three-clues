// Importing Daily Premiere profiles from the old backend's `state` reply (lib/daily-import.ts):
// the rebuilt profile must produce the very same view (streaks, totals, histogram, last 7 days, today's game).
import assert from 'node:assert/strict';
import {openDaily,dailyAction,dailyView,dailyDate} from '../lib/daily.ts';
import {profileFromLegacyView,parseLegacyDailyView} from '../lib/daily-import.ts';

const dayMs=86400000,launch=Date.parse('2026-10-09T12:00:00Z');
let seed=7;const rand=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
/** Plays one day with the real game rules: hit on clue `solveAt` (0-2), or never when solveAt is 3. */
function play(p,solveAt,now,stopAfter=3){
 for(let stage=0;stage<3&&!p.done&&stage<stopAfter;stage++){
  if(stage===solveAt)dailyAction(p,'guess',p.title,now);
  else if(rand()<0.3)dailyAction(p,'skip',null,now);
  else dailyAction(p,'guess',`Not it ${stage}`,now);
 }
}
/** Builds a real profile over `days` days, with the given chance of playing and of solving each day. */
function simulate({days,playChance,solveChance,todayStop=3,streakTail=0}){
 let p=null,version=0;
 for(let d=0;d<days;d++){
  const now=launch+d*dayMs,last=d===days-1;
  const tail=d>=days-streakTail;
  if(!tail&&!last&&rand()>playChance)continue;
  p=openDaily(p,now);version++;
  play(p,tail||rand()<solveChance?Math.floor(rand()*3):3,now,last?todayStop:3);
 }
 return {p,version,now:launch+(days-1)*dayMs};
}
function roundTrip({p,version,now},mutate=v=>v){
 const old=dailyView(p,version,now);
 const reply=mutate(JSON.parse(JSON.stringify(old)));
 const imported=profileFromLegacyView(reply,now);
 assert.ok(imported,'something to import');
 assert.equal(imported.version,version);
 return {old,next:dailyView(imported.profile,imported.version,now),imported};
}

// Many random histories: the rebuilt view is identical.
let checked=0;
for(let i=0;i<300;i++){
 const scenario={days:5+Math.floor(rand()*75),playChance:0.4+rand()*0.6,solveChance:0.3+rand()*0.7,todayStop:1+Math.floor(rand()*3),streakTail:rand()<0.4?Math.floor(rand()*40):0};
 const run=simulate(scenario);
 if(!run.p)continue;
 const {old,next,imported}=roundTrip(run);
 assert.deepEqual(next,old,JSON.stringify(scenario));
 // Dates stay in order and before today, and the profile keeps working tomorrow.
 const h=imported.profile.history;
 for(let k=1;k<h.length;k++)assert.ok(h[k-1].date<h[k].date);
 const tomorrow=openDaily(structuredClone(imported.profile),run.now+dayMs),original=openDaily(structuredClone(run.p),run.now+dayMs);
 assert.deepEqual(dailyView(tomorrow,1,run.now+dayMs).stats,dailyView(original,1,run.now+dayMs).stats);
 checked++;
}
assert.ok(checked>250);

// A long perfect streak (well past the 7 visible days) survives, and grows tomorrow.
{
 const run=simulate({days:60,playChance:1,solveChance:1,streakTail:60});
 const {old,next,imported}=roundTrip(run);
 assert.equal(old.stats.streak,60);assert.equal(next.stats.streak,60);assert.equal(next.stats.bestStreak,60);
 const p=openDaily(imported.profile,run.now+dayMs);dailyAction(p,'guess',p.title,run.now+dayMs);
 assert.equal(dailyView(p,2,run.now+dayMs).stats.streak,61);
}
// Today's half-played game carries over, guesses included, and the next guess still works.
{
 const run=simulate({days:20,playChance:1,solveChance:1,todayStop:1,streakTail:19});
 assert.equal(run.p.done,false);assert.equal(run.p.stage,1);
 const {old,next,imported}=roundTrip(run);
 assert.deepEqual(next.guesses,old.guesses);assert.equal(next.stage,1);assert.equal(next.done,false);assert.equal(next.answer,null);
 dailyAction(imported.profile,'guess',imported.profile.title,run.now);
 assert.equal(imported.profile.score,200);assert.equal(dailyView(imported.profile,9,run.now).stats.streak,old.stats.streak+1);
}
// An older backend without the histogram: the totals and streaks still match.
{
 const run=simulate({days:70,playChance:0.8,solveChance:0.7,streakTail:12});
 const {old,next}=roundTrip(run,v=>{delete v.performance;return v;});
 assert.deepEqual(next.stats,old.stats);assert.deepEqual(next.history,old.history);
}
// A brand-new pass has nothing to import; junk is rejected.
const fresh=dailyView(openDaily(null,launch),1,launch);
assert.equal(profileFromLegacyView(fresh,launch),null);
for(const junk of [null,'x',{},{...fresh,date:'nope'},{...fresh,stage:5},{...fresh,score:150},{...fresh,version:0},{...fresh,marks:['hit','hit','hit','hit']},{...fresh,history:[{date:'2026-10-10',score:300,marks:['hit']},{date:'2026-10-09',score:300,marks:['hit']}]},{...fresh,stats:{...fresh.stats,played:-1}},{...fresh,guesses:['x'.repeat(151)]}])
 assert.equal(parseLegacyDailyView(junk),null,JSON.stringify(junk).slice(0,80));
assert.equal(dailyDate(launch),'2026-10-09');
console.log(`daily-import tests passed (${checked} random histories)`);
