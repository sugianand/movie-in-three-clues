import assert from 'node:assert/strict';
import {survivalTier,survivalRules,survivalLevelUp,survivalRemainingMs,survivalResolve,survivalLives,survivalOver,hearts,survivalTitles,survivalSquares,survivalShareBody,survivalMaxLives} from '../lib/survival.ts';
import {buildShareText,updateBest,bestFor,parseBests,readBests,writeBests} from '../lib/practice.ts';

const r=(points,solvedOn=points?(4-points/100):0)=>({title:'Secret',year:2000,language:'X',points,solvedOn});
// Ramp
assert.deepEqual([0,4,5,9,10,15,99].map(survivalTier),[0,0,1,1,2,3,19]);
assert.deepEqual(survivalRules(0),{tier:0,clueCount:3,seconds:40});
assert.deepEqual(survivalRules(5),{tier:1,clueCount:3,seconds:35});
assert.equal(survivalRules(14).clueCount,3);assert.equal(survivalRules(15).clueCount,2);
assert.equal(survivalRules(99).seconds,15,'timer floors at 15s');
assert.equal(survivalLevelUp(0),false);assert.equal(survivalLevelUp(5),true);assert.equal(survivalLevelUp(6),false);
assert.equal(survivalRemainingMs(1000,1000,0),40000);assert.equal(survivalRemainingMs(1000,200000,0),0);
// Resolve
assert.deepEqual(survivalResolve(0,true,3),{solved:true,points:300,done:true,nextClue:0});
assert.equal(survivalResolve(1,false,3).done,false);
assert.equal(survivalResolve(1,false,2).done,true,'two-clue titles end on clue 2');
assert.equal(survivalResolve(1,true,2).points,200);
// Lives
assert.equal(survivalLives([]),3);
assert.equal(survivalLives([r(300),r(0),r(100)]),2);
assert.equal(survivalLives([r(0),r(0),r(0),r(0)]),0,'never below zero');
assert.equal(survivalOver([r(0),r(0)]),false);assert.equal(survivalOver([r(0),r(0),r(0)]),true);
assert.equal(hearts(2),'❤️❤️🖤');assert.equal(hearts(0),'🖤🖤🖤');assert.equal(hearts(9),'❤️❤️❤️');
assert.equal(survivalTitles([r(300),r(0),r(200)]),2);
// Share is spoiler-free
const run=[r(300),r(200),r(0),r(100),r(0),r(0)];
const text=buildShareText('survival','mixed',run);
assert.ok(text.startsWith('Three Clues · Solo Practice (Survival · Mixed movies)'));
assert.ok(text.includes('🟩🟨⬛🟧⬛⬛'));assert.ok(text.includes('🖤🖤🖤 3 titles survived · 600 pts'));
assert.ok(!text.includes('Secret'));
assert.equal(survivalSquares([]),'⬛');
assert.equal(survivalSquares(Array(40).fill(r(300))).length,'…'.length+30*'🟩'.length);
assert.ok(survivalShareBody([r(300)]).includes('1 title survived'));
// Bests are separate per mode and pool
const b=updateBest({mixed:{score:900,streak:3,solved:4}},'mixed',{total:500,solved:3,bestStreak:2,rounds:5},'survival');
assert.equal(b.isNew,true);assert.equal(b.bests.mixed.score,900);assert.equal(bestFor(b.bests,'mixed','survival').score,500);
assert.equal(bestFor(b.bests,'indian','survival'),undefined);assert.equal(bestFor(b.bests,'mixed','blitz'),undefined);
assert.equal(updateBest(b.bests,'mixed',{total:400,solved:1,bestStreak:1,rounds:4},'survival').isNew,false);
const mem=new Map(),st={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)};
writeBests(st,b.bests);assert.deepEqual(readBests(st),b.bests);
assert.deepEqual(parseBests('{"survival":{"tv":{"score":10,"streak":1,"solved":1}}}'),{survival:{tv:{score:10,streak:1,solved:1}}});
assert.equal(survivalMaxLives,3);
console.log('survival tests passed');
