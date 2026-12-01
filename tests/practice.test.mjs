import assert from 'node:assert/strict';
import {movies} from '../lib/game.ts';
import {poolIndices,poolCount,buildDeck,shuffle,resolveGuess,pointsForClue,summarize,currentStreak,updateBest,parseBests,readBests,writeBests,guessMatches,runLength,practiceStorageKey} from '../lib/practice.ts';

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
console.log('practice ok');
