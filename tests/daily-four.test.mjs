import assert from 'node:assert/strict';
import {dfCardData,dfCount,dfGames,dfLine,dfMaxStars,dfNext,dfShareText,dfStars,dfSwept,dfToday,dfTotal,parseDfSave,recordDf} from '../lib/daily-four.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {shareCardAlt,shareCardFilename} from '../lib/share-card.ts';

const day='2026-12-15',tomorrow='2026-12-16',empty=parseDfSave(null);

/* Stars */
assert.equal(dfMaxStars,12);
for(const g of dfGames){assert.equal(dfStars(g.id,0),0);g.cuts.forEach((c,i)=>{assert.equal(dfStars(g.id,c),i+1);assert.equal(dfStars(g.id,c-1),i);});}
assert.equal(dfLine('premiere',200),'200');assert.equal(dfLine('reel',8),'8/10');assert.equal(dfLine('scratch',1850),'1,850');

/* Saves survive anything */
for(const junk of ['','{','null','[]','{"day":5}','{"day":"2026-12-15","results":7,"seen":"x","streak":4}'])assert.doesNotThrow(()=>parseDfSave(junk));
assert.deepEqual(parseDfSave('{"day":"2026-12-15","results":{"reel":-4,"string":"9","fake":3},"seen":["reel","fake"],"stage":9}'),{day,results:{reel:0},stage:2,seen:['reel'],streak:{days:0,last:''}});

/* A day played in any order ends in one sweep */
const orders=[['premiere','string','scratch','reel'],['reel','scratch','string','premiere']],scores={premiere:300,string:950,scratch:1100,reel:2};
for(const order of orders){
 let s=empty,sweeps=0;
 order.forEach((g,i)=>{
  const r=recordDf(s,{},day,g,scores[g]);s=r.save;sweeps+=r.swept;
  assert.equal(dfCount(s.results),i+1);assert.equal(dfSwept(s.results),i===3);
  const again=recordDf(s,{},day,g,0);assert.equal(again.changed,false);assert.equal(again.swept,false);assert.deepEqual(again.save.results,s.results,'the first result stands');
 });
 assert.equal(sweeps,1);assert.deepEqual(s.streak,{days:1,last:day});
 assert.equal(dfTotal(s.results),3+3+2+0);
 assert.deepEqual(parseDfSave(JSON.stringify(s)),s);
 // The next day starts clean and can extend the streak; a missed day resets it.
 let t=s;for(const g of order)t=recordDf(t,{},tomorrow,g,0).save;
 assert.deepEqual(t.streak,{days:2,last:tomorrow});
 let late=s;for(const g of order)late=recordDf(late,{},'2026-12-19',g,0).save;
 assert.equal(late.streak.days,1);
 assert.equal(recordDf(t,{},day,'reel',9).changed,false,'yesterday never replaces today');
 assert.deepEqual(recordDf(t,{},day,'reel',9).save,t);
}

/* Dailies finished before this record existed still count, and half-played ones are offered first */
const raw={reel:JSON.stringify({daily:{day,marks:Array(10).fill(true)}}),scratch:JSON.stringify({daily:{day,results:[{pick:1,hit:true,points:400,left:80,clues:0}]}}),string:JSON.stringify({daily:{day,tries:[[1,2,3,4]],clues:[]}})};
const now=dfToday(empty,raw,day);
assert.deepEqual(now.save.results,{reel:10});assert.deepEqual(now.open,['scratch','string']);
assert.equal(dfNext(now.save.results,now.open).id,'string');
assert.equal(dfNext({},[]).id,'premiere');assert.equal(dfNext(scores),null);
assert.deepEqual(dfToday(empty,raw,tomorrow),{save:{...empty,day:tomorrow},open:[]});
assert.equal(dfCount(recordDf(empty,raw,day,'premiere',100).save.results),2);
assert.deepEqual(dfToday({...empty,day,stage:1},{},day).open,['premiere']);
// Finishing the reel writes its own save first; filing it afterwards must still register as a change.
assert.equal(recordDf(empty,raw,day,'reel',10).changed,true);

/* Sharing shows stars only */
const text=dfShareText(scores,day,3);
assert.match(text,/Daily Four #1\n/);assert.match(text,/8\/12 stars · 3 day sweep streak/);assert.equal(text.split('⭐').length-1,8);
const card=dfCardData(scores,day,1);
assert.deepEqual(card.cells,['hi','hi','mid','miss']);assert.equal(card.score,8);assert.equal(card.badge,undefined);
assert.equal(dfCardData({premiere:300,string:1000,scratch:3000,reel:10},day,1).badge,'PERFECT TWELVE');
assert.equal(shareCardFilename(card),'three-clues-four-daily-four.png');assert.match(shareCardAlt(card),/4 puzzles/);

/* XP and achievements */
const sweep=(stars,streak=1,id='df:x')=>({kind:'sweep',id,at:Date.UTC(2026,11,15,15),stars,streak});
assert.equal(xpForEvent(sweep(0)),100);assert.equal(xpForEvent(sweep(12)),160);assert.equal(xpForEvent(sweep(99)),160);
const one=applyEvent(emptyProgression(),sweep(8));
assert.deepEqual(one.award.unlocked.map(a=>a.id),['clean-sweep']);assert.equal(applyEvent(one.state,sweep(8)).award.duplicate,true);
assert.deepEqual(applyEvent(one.state,sweep(12,7,'df:y')).award.unlocked.map(a=>a.id),['sweep-7','perfect-twelve']);
console.log('daily four ok');
