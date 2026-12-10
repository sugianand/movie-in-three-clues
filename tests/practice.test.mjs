import assert from 'node:assert/strict';
import {movies} from '../lib/game.ts';
import {poolIndices,poolCount,buildDeck,shuffle,resolveGuess,pointsForClue,summarize,currentStreak,updateBest,parseBests,readBests,writeBests,guessMatches,runLength,practiceStorageKey,bestFor,blitzDurationMs,blitzRemainingMs,blitzExpired,blitzUrgent,formatClock,blitzScoredRounds,blitzFlashFor,shareSquare,buildShareText,shareUrl} from '../lib/practice.ts';

const seeded=seed=>()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);

// Pools
for(const pool of ['mixed','indian','hollywood','tv']){
 const ids=poolIndices(pool,'all');
 assert.ok(ids.length>=20,`${pool} pool has titles`);
 for(const i of ids){const r=movies[i].region;assert.ok(pool==='mixed'?r!=='tv':r===pool,`${pool} contains ${r}`);}
}
assert.equal(poolIndices('mixed','all').length,poolCount('mixed','all'));
assert.equal(poolCount('mixed','classic')+poolCount('mixed','modern'),poolCount('mixed','all'));
assert.ok(poolIndices('indian','classic').every(i=>movies[i].year<2010));
assert.ok(poolIndices('tv','modern').every(i=>movies[i].year>=2010));

// Decks
const d=buildDeck('mixed','all',10,seeded(1));
assert.equal(d.length,10);
assert.equal(new Set(d.map(i=>movies[i].title)).size,10,'no repeats');
assert.notDeepEqual(buildDeck('mixed','all',10,seeded(2)),d,'different seeds shuffle differently');
assert.deepEqual(buildDeck('mixed','all',10,seeded(1)),d,'seeded deck is deterministic');
const endless=buildDeck('tv','all',0,seeded(3));
assert.equal(endless.length,poolCount('tv','all'));
assert.equal(new Set(endless.map(i=>movies[i].title)).size,endless.length);
assert.equal(runLength(endless,0),endless.length);
assert.equal(runLength(d,5),5);
assert.equal(buildDeck('hollywood','classic',5).every(i=>movies[i].year<2010&&movies[i].region==='hollywood'),true);
assert.deepEqual([...shuffle([1,2,3,4,5],seeded(9))].sort(),[1,2,3,4,5]);

// Scoring
assert.deepEqual([0,1,2].map(pointsForClue),[300,200,100]);
assert.deepEqual(resolveGuess(0,true),{solved:true,points:300,done:true,nextClue:0});
assert.deepEqual(resolveGuess(1,true),{solved:true,points:200,done:true,nextClue:1});
assert.deepEqual(resolveGuess(2,true),{solved:true,points:100,done:true,nextClue:2});
assert.deepEqual(resolveGuess(0,false),{solved:false,points:0,done:false,nextClue:1});
assert.deepEqual(resolveGuess(1,false),{solved:false,points:0,done:false,nextClue:2});
assert.deepEqual(resolveGuess(2,false),{solved:false,points:0,done:true,nextClue:2});

// Matching (typo tolerance shared with the main game)
const titanic=movies.find(m=>m.title==='Titanic');
assert.ok(guessMatches('titanic',titanic));
assert.ok(guessMatches('Titanik',titanic));
assert.ok(!guessMatches('Avatar',titanic));
assert.ok(!guessMatches('   ',titanic));
const dark=movies.find(m=>m.title==='The Dark Knight');
assert.ok(guessMatches('dark knight',dark),'alias');

// Summary and streaks
const r=(points)=>({title:'x',year:2000,language:'English',points,solvedOn:points?(4-points/100):0});
const rounds=[r(300),r(200),r(0),r(100),r(300),r(300)];
assert.deepEqual(summarize(rounds),{total:1200,solved:5,bestStreak:3,rounds:6});
assert.equal(currentStreak(rounds),3);
assert.equal(currentStreak([r(300),r(0)]),0);
assert.deepEqual(summarize([]),{total:0,solved:0,bestStreak:0,rounds:0});

// Bests
let u=updateBest({}, 'mixed',{total:500,solved:3,bestStreak:2,rounds:5});
assert.equal(u.isNew,true);assert.equal(u.bests.mixed.score,500);
let u2=updateBest(u.bests,'mixed',{total:400,solved:4,bestStreak:4,rounds:5});
assert.equal(u2.isNew,false);assert.equal(u2.bests.mixed.score,500);assert.equal(u2.bests.mixed.streak,4);
assert.equal(updateBest(u2.bests,'mixed',{total:500,solved:1,bestStreak:1,rounds:5}).isNew,false,'tie is not new');
assert.equal(updateBest(u2.bests,'indian',{total:100,solved:1,bestStreak:1,rounds:5}).isNew,true,'per pool');
assert.equal(updateBest({}, 'tv',{total:0,solved:0,bestStreak:0,rounds:5}).isNew,false,'zero is not a best');

// Storage resilience
assert.deepEqual(parseBests('not json'),{});
assert.deepEqual(parseBests(null),{});
assert.deepEqual(parseBests('{"mixed":{"score":"x"}}'),{});
const mem=new Map(),store={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)};
assert.equal(writeBests(store,u2.bests),true);
assert.deepEqual(readBests(store),u2.bests);
assert.ok(mem.has(practiceStorageKey));
assert.equal(writeBests({setItem(){throw Error('blocked');}},u2.bests),false);
assert.deepEqual(readBests({getItem(){throw Error('blocked');}}),{});

// Blitz time math (injected clock)
assert.equal(blitzDurationMs,90000);
assert.equal(blitzRemainingMs(1000,1000),90000);
assert.equal(blitzRemainingMs(1000,31000),60000);
assert.equal(blitzRemainingMs(1000,91000),0);
assert.equal(blitzRemainingMs(1000,500000),0,'never negative');
assert.equal(blitzRemainingMs(1000,0),90000,'clock skew never exceeds duration');
assert.equal(blitzExpired(0,89999),false);assert.equal(blitzExpired(0,90000),true);
assert.equal(blitzUrgent(10000),true);assert.equal(blitzUrgent(10001),false);assert.equal(blitzUrgent(0),false);
assert.equal(formatClock(90000),'1:30');assert.equal(formatClock(89001),'1:30');assert.equal(formatClock(9000),'0:09');assert.equal(formatClock(1),'0:01');assert.equal(formatClock(0),'0:00');assert.equal(formatClock(-5),'0:00');
const fr=(points,at)=>({round:r(points),finishedAt:at});
assert.equal(blitzScoredRounds([fr(300,10),fr(200,90000),fr(100,90001)],0).length,2,'round finished after the deadline does not score');
assert.ok(blitzFlashFor(r(0))>blitzFlashFor(r(300)));

// Blitz bests: separate per pool and mode, old saves still load
assert.deepEqual(parseBests('{"mixed":{"score":500,"streak":2,"solved":3}}'),{mixed:{score:500,streak:2,solved:3}},'old v1 data loads');
let b1=updateBest({mixed:{score:500,streak:2,solved:3}},'mixed',{total:300,solved:2,bestStreak:2,rounds:3},'blitz');
assert.equal(b1.isNew,true,'blitz best is separate from classic');
assert.equal(b1.bests.mixed.score,500);assert.equal(b1.bests.blitz.mixed.score,300);
assert.equal(updateBest(b1.bests,'mixed',{total:200,solved:1,bestStreak:1,rounds:2},'blitz').isNew,false);
assert.equal(updateBest(b1.bests,'indian',{total:100,solved:1,bestStreak:1,rounds:2},'blitz').isNew,true,'blitz per pool');
assert.equal(bestFor(b1.bests,'mixed','blitz').score,300);assert.equal(bestFor(b1.bests,'mixed').score,500);assert.equal(bestFor(b1.bests,'tv','blitz'),undefined);
const mem2=new Map(),st2={getItem:k=>mem2.get(k)??null,setItem:(k,v)=>mem2.set(k,v)};
writeBests(st2,b1.bests);assert.deepEqual(readBests(st2),b1.bests,'blitz round-trips');
assert.deepEqual(parseBests('{"blitz":{"tv":{"score":-1},"mixed":"x"},"indian":{"score":200}}'),{indian:{score:200,streak:0,solved:0}},'bad blitz entries dropped');
assert.deepEqual(parseBests('{"blitz":5}'),{});

// Share text
const sr=[{...r(300),title:'SECRET A',solvedOn:1},{...r(200),title:'SECRET B',solvedOn:2},{...r(100),title:'SECRET C',solvedOn:3},r(0)];
sr[3]={...sr[3],title:'SECRET D'};
assert.deepEqual(sr.map(shareSquare),['🟩','🟨','🟧','⬛']);
const txt=buildShareText('blitz','mixed',sr);
assert.equal(txt,`Three Clues · Solo Practice (Blitz · Mixed movies)\n🟩🟨🟧⬛ 600 pts · 3/4 solved\n${shareUrl}`);
assert.ok(!/SECRET/.test(txt),'no titles');
assert.ok(buildShareText('classic','tv',sr).startsWith('Three Clues · Solo Practice (Classic · TV shows)'));
assert.ok(buildShareText('blitz','mixed',[]).includes('0 pts · 0/0 solved'));
console.log('practice ok');

// Poster Peek: separate bests, bonus rounds, share mark, deck filter. Old saves keep loading.
{
 const run={total:500,solved:3,bestStreak:2,rounds:4},bonusRounds=[{title:'A',year:2000,language:'English',points:350,solvedOn:1,bonus:50},{title:'B',year:2001,language:'English',points:0,solvedOn:0}];
 assert.equal(summarize(bonusRounds).bonus,50);assert.equal(summarize(bonusRounds).total,350);
 let b=parseBests('{"mixed":{"score":100,"streak":1,"solved":1}}');
 assert.equal(bestFor(b,'mixed','classic',true),undefined);
 const u=updateBest(b,'mixed',run,'classic',true);
 assert.equal(u.isNew,true);assert.equal(bestFor(u.bests,'mixed','classic',true).score,500);
 assert.equal(bestFor(u.bests,'mixed','classic').score,100,'normal best untouched');
 assert.equal(bestFor(updateBest(u.bests,'indian',run,'survival',true).bests,'indian','survival',true).score,500);
 assert.equal(bestFor(updateBest(u.bests,'indian',run,'survival',true).bests,'indian','survival'),undefined);
 assert.equal(updateBest(u.bests,'mixed',{...run,total:400},'classic',true).isNew,false);
 const rt=parseBests(JSON.stringify(u.bests));assert.equal(bestFor(rt,'mixed','classic',true).score,500);
 assert.deepEqual(parseBests('{"peek":{"classic":{"mixed":{"score":-5}},"blitz":7}}'),{});
 const only=i=>i%2===0;
 for(const i of poolIndices('mixed','all',only))assert.equal(i%2,0);
 assert.ok(poolCount('mixed','all',only)<poolCount('mixed','all'));
 assert.ok(buildDeck('mixed','all',5,seeded(3),only).every(only));
 const t=buildShareText('classic','mixed',bonusRounds,'https://x',true);
 assert.ok(t.includes('🖼️')&&t.includes('50 Peek bonus')&&!t.includes('A'+'\n'));
 assert.ok(buildShareText('survival','mixed',bonusRounds,'https://x',true).includes('🖼️'));
 assert.ok(!buildShareText('classic','mixed',bonusRounds,'https://x').includes('🖼️'));
}
console.log('practice peek tests passed');
