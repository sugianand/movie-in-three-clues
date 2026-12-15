import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies,activeMovieIds} from '../lib/game.ts';
import {cleanCap,clueLeaks} from '../lib/cap.ts';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {poolIndices} from '../lib/practice.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {parseChallenge} from '../lib/rewind.ts';
import {outcomeColors,outcomeGlyph,shareCardAlt} from '../lib/share-card.ts';
import {buildRoll,callTicket,coinRadius,dailyRollSeed,foilCells,foilCols,foilKept,foilLeft,foilRows,goldenTicket,newFoil,packFoil,parseScratchSave,rollHits,rollTotal,saveDailyRoll,saveRollBest,scratchCardData,scratchClueCost,scratchFloor,scratchLine,scratchMax,scratchShareText,scratchTickets,startRoll,ticketGrade,ticketValue,unpackFoil} from '../lib/scratch.ts';

const posters=posterMap(buildPosterIndex(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)))),movies,activeMovieIds);
const ids=pool=>poolIndices(pool,'all',i=>posters.has(i));

// Every pool prints a full, fair, repeatable roll, and every poster exists.
for(const pool of ['mixed','indian','hollywood','tv'])for(const seed of ['abcd','k3f9a2',dailyRollSeed('2026-12-15')]){
 const roll=buildRoll(ids(pool),movies,seed);
 assert.equal(roll.length,scratchTickets);assert.deepEqual(roll,buildRoll(ids(pool),movies,seed));
 assert.equal(new Set(roll.map(t=>t.id)).size,scratchTickets);
 for(const t of roll){
  assert.equal(new Set(t.options).size,4);assert.ok(t.options.includes(t.id));assert.equal(t.clues.length,3);assert.ok(posters.get(t.id));
  for(const c of t.clues){assert.ok(!clueLeaks(movies[t.id],c));for(const o of t.options)if(o!==t.id)assert.ok(cleanCap(movies[o],movies[t.id],c));}
 }
}
assert.notDeepEqual(buildRoll(ids('mixed'),movies,'abcd'),buildRoll(ids('mixed'),movies,'abce'));

// Foil: a dab takes a coin-sized patch, a line takes everything between, and nothing comes off twice.
const foil=newFoil();assert.equal(foilLeft(foil),100);
const dab=scratchLine(foil,.5,.3,.5,.3);assert.ok(dab>=8&&dab<=14,`dab ${dab}`);assert.equal(scratchLine(foil,.5,.3,.5,.3),0);
const swipe=newFoil(),off=scratchLine(swipe,0,.2,1,.2);
assert.ok(off>=foilCols*3&&off<=foilCols*5,`swipe ${off}`);assert.equal(swipe.reduce((a,b)=>a+b,0),off);
const row=Math.floor(.2*foilRows);for(let c=0;c<foilCols;c++)assert.equal(swipe[row*foilCols+c],1,'no gaps along a fast swipe');
const steps=newFoil();for(let i=0;i<40;i++)scratchLine(steps,i/40,.2,(i+1)/40,.2);assert.deepEqual(steps,swipe,'fast and slow strokes cost the same');
assert.equal(scratchLine(newFoil(),-2,-2,-1.5,-2),0,'outside the ticket is free');
assert.ok(coinRadius*foilCols>1);

// Value: starts at the top, only ever falls, costs triple in the title zone, stops at the floor, doubles on gold.
assert.equal(ticketValue(newFoil(),0),scratchMax);assert.equal(ticketValue(newFoil(),0,true),scratchMax*2);
assert.equal(ticketValue(newFoil(),2),scratchMax-2*scratchClueCost);
const low=newFoil();scratchLine(low,0,.88,1,.88);
const lost=f=>scratchMax-ticketValue(f,0);assert.ok(Math.abs(lost(low)-3*lost(swipe))<=15,`${lost(low)} vs ${lost(swipe)}`);
const bare=newFoil().fill(1);assert.equal(ticketValue(bare,3),scratchFloor);assert.equal(ticketValue(bare,3,true),scratchFloor*2);assert.equal(foilLeft(bare),0);
let before=scratchMax;const worn=newFoil();for(let y=0;y<1;y+=.03){scratchLine(worn,0,y,1,y);const v=ticketValue(worn,0);assert.ok(v<=before&&v%5===0);before=v;}

// Foil survives a save, and junk saves come back as fresh foil.
assert.deepEqual(unpackFoil(packFoil(worn)),worn);assert.deepEqual(unpackFoil(packFoil(low)),low);assert.equal(packFoil(low).length,foilCells/4);
for(const bad of [undefined,null,'','zz',7,'g'.repeat(foilCells/4)])assert.equal(foilLeft(unpackFoil(bad)),100);

// A roll: right calls pay the ticket, a wrong one voids it, and a finished roll takes no more calls.
const deck=buildRoll(ids('mixed'),movies,'abcd');let run=startRoll('free','mixed','abcd',deck);
assert.equal(callTicket(run,-1,newFoil(),0),run,'only the four titles count');
run=callTicket(run,deck[0].id,newFoil(),0);assert.deepEqual(run.results[0],{pick:deck[0].id,hit:true,points:500,left:100,clues:0});
run=callTicket(run,deck[1].options.find(o=>o!==deck[1].id),newFoil(),0);assert.equal(run.results[1].points,0);assert.equal(run.results[1].hit,false);
run=callTicket(run,deck[2].id,swipe,1);assert.equal(run.results[2].points,ticketValue(swipe,1));
run=callTicket(run,deck[3].id,bare,3);run=callTicket(run,deck[4].id,newFoil(),0);
assert.equal(run.results[goldenTicket].points,1000);assert.equal(callTicket(run,deck[0].id,newFoil(),0),run);
assert.equal(rollHits(run.results),4);assert.equal(rollTotal(run.results),500+ticketValue(swipe,1)+50+1000);
assert.deepEqual(run.results.map(ticketGrade),['hi','miss',ticketValue(swipe,1)>=250?'mid':'low','low','hi']);
assert.equal(ticketGrade({hit:true,points:600},goldenTicket),'mid','gold is graded before doubling');
assert.equal(foilKept([]),0);

// Daily: foil and clues in hand are kept, the streak counts once a day, and a gap resets it.
let save=parseScratchSave(null);
save=parseScratchSave(JSON.stringify(saveDailyRoll(save,'2026-12-15',run.results.slice(0,2),low,2)));
assert.equal(save.daily.results.length,2);assert.equal(save.daily.clues,2);assert.deepEqual(unpackFoil(save.daily.foil),low);assert.equal(save.streak.days,0);
save=saveDailyRoll(save,'2026-12-15',run.results);assert.equal(save.streak.days,1);assert.equal(save.daily.foil,undefined);
assert.equal(saveDailyRoll(save,'2026-12-15',run.results).streak.days,1);
assert.equal(saveDailyRoll(save,'2026-12-16',run.results).streak.days,2);assert.equal(saveDailyRoll(save,'2026-12-18',run.results).streak.days,1);
for(const bad of ['nope','null','[]','{"daily":{"day":"x","results":[]}}','{"daily":{"day":"2026-12-15","results":7}}'])assert.deepEqual(parseScratchSave(bad),{bests:{},streak:{days:0,last:''}});
const odd=parseScratchSave('{"bests":{"tv":90.5,"x":4},"daily":{"day":"2026-12-15","results":[null,{"hit":true,"points":99999,"left":400},{"hit":false,"points":300}],"clues":9}}');
assert.deepEqual(odd.bests,{tv:90});assert.deepEqual(odd.daily.results.map(r=>r.points),[0,1000,0]);assert.equal(odd.daily.results[1].left,100);assert.equal(odd.daily.clues,3);
const best=saveRollBest(parseScratchSave(null),'tv',700);assert.ok(best.isBest);assert.ok(!saveRollBest(best.save,'tv',700).isBest);assert.ok(!saveRollBest(parseScratchSave(null),'tv',0).isBest);

// Sharing never names a title or a clue, and the link deals the same roll back.
const free=scratchShareText(run,'2026-12-15'),daily=scratchShareText({...run,kind:'daily'},'2026-12-15'),card=scratchCardData(run,'2026-12-15',true);
assert.deepEqual(parseChallenge(/\?scratch=(\S+)/.exec(free)[1]),{pool:'mixed',seed:'abcd',target:rollTotal(run.results)});
assert.match(daily,/Daily Scratch #1 /);assert.ok(!daily.includes('abcd'));
for(const t of deck)for(const s of [movies[t.id].title,...t.clues])for(const out of [free,daily,JSON.stringify(card)])assert.ok(!out.includes(s));
assert.match(shareCardAlt(card),/5 tickets shown/);for(const c of card.cells)assert.ok(outcomeColors[c]&&outcomeGlyph(c));

const event={kind:'scratch',id:'so:2026-12-15',at:Date.UTC(2026,11,15,12),hits:4,points:2000,daily:true};
assert.equal(xpForEvent(event),10+40+40+30);const once=applyEvent(emptyProgression(),event);assert.ok(applyEvent(once.state,event).award.duplicate);
console.log('PASS: Scratch Off rolls, foil, values, calls, daily saves, links and sharing.');
