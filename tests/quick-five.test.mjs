import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies} from '../lib/game.ts';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {poolIndices} from '../lib/practice.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {newSeed} from '../lib/rewind.ts';
import {buildQfDeck,parseQfBest,parseQfChallenge,qfChallengeUrl,qfClueMax,qfMaxPoints,qfNext,qfOver,qfPick,qfReveal,qfRounds,qfSettled,qfShareText,qfSolved,qfSquares,qfStreak,qfTotal,qfVerdict,startQf} from '../lib/quick-five.ts';

const posters=posterMap(buildPosterIndex(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)))),movies,movies.keys());
const ids=poolIndices('mixed','all',i=>posters.has(i));
assert.equal(qfMaxPoints,1500);

// Every seed deals five different titles with posters, and the same seed always deals the same five.
for(let n=0;n<60;n++){
 const seed=`seed${n}`,deck=buildQfDeck(ids,movies,seed);
 assert.equal(deck.length,qfRounds);assert.equal(new Set(deck.map(r=>r.id)).size,qfRounds);
 if(n<5)assert.deepEqual(deck,buildQfDeck(ids,movies,seed));
 for(const r of deck){assert.ok(posters.has(r.id));assert.equal(new Set(r.options).size,4);assert.ok(r.options.includes(r.id));assert.ok(r.clues.every(c=>c.length<=qfClueMax));}
}

// One guess per clue: a wrong tap crosses the title out and opens the next clue, and the third miss ends the round.
const start=startQf('abcd',buildQfDeck(ids,movies,'abcd')),wrong=r=>r.deck[r.pos].options.filter(o=>o!==r.deck[r.pos].id&&!r.out.includes(o)),right=r=>qfPick(r,r.deck[r.pos].id);
assert.equal(qfNext(start),start,'an open round cannot be skipped');assert.equal(qfPick(start,-1),start);
let r=right(start);assert.deepEqual(r.log,[{id:start.deck[0].id,clue:1,points:300}]);
assert.ok(qfSettled(r)&&!qfOver(r));assert.equal(right(r),r,'a settled round takes no more taps');assert.equal(qfReveal(r),r);
r=qfNext(r);assert.deepEqual([r.pos,r.clue,r.out],[1,0,[]]);
const miss=wrong(r)[0];r=qfPick(r,miss);assert.deepEqual([r.clue,r.out,qfSettled(r)],[1,[miss],false]);assert.equal(qfPick(r,miss),r,'a crossed-out title does nothing');
r=right(r);assert.equal(r.log[1].points,200);assert.equal(qfStreak(r),2);
r=qfReveal(qfReveal(qfNext(r)));assert.equal(r.clue,2);assert.equal(qfReveal(r),r,'there are only three clues');
r=right(r);assert.equal(r.log[2].points,100);
r=qfNext(r);for(let i=0;i<3;i++)r=qfPick(r,wrong(r)[0]);
assert.deepEqual([r.log[3].clue,r.log[3].points,qfStreak(r)],[0,0,0]);
r=right(qfNext(r));assert.ok(qfOver(r));assert.equal(qfNext(r),r);
assert.deepEqual([qfTotal(r),qfSolved(r),qfStreak(r)],[900,4,1]);
assert.ok(new Set([0,400,800,1200,1500].map(qfVerdict)).size===5);

// Sharing shows squares only, and the link deals a friend the same five.
const text=qfShareText(r);assert.equal(qfSquares(r),'🟩🟨🟧⬛🟩');assert.ok(text.includes('900/1500'));
for(const x of r.log)assert.ok(!text.includes(movies[x.id].title));
assert.deepEqual(parseQfChallenge(new URL(qfChallengeUrl(r)).searchParams.get('five')),{seed:'abcd',target:900});
assert.ok(parseQfChallenge(`${newSeed()}.1500`));assert.equal(parseQfChallenge('abcd.9999').target,qfMaxPoints);
for(const bad of [null,'','abcd','abc.1','ABCD.10','abcd.-1','abcd.12345','<b>xx.1'])assert.equal(parseQfChallenge(bad),null,String(bad));

// Saved best survives junk.
assert.equal(parseQfBest('{"best":900}'),900);for(const bad of [null,'','nope','null','[]','{"best":-4}','{"best":"9"}'])assert.equal(parseQfBest(bad),0);assert.equal(parseQfBest('{"best":99999}'),qfMaxPoints);

// XP is paid once per run.
const event={kind:'five',id:'qf:abcd:1',at:Date.UTC(2026,11,15,12),solves:4,points:900};
assert.equal(xpForEvent(event),5+20+9);const once=applyEvent(emptyProgression(),event);assert.equal(once.award.xp,34);assert.ok(applyEvent(once.state,event).award.duplicate);
console.log('PASS: Quick Five deals, one guess per clue, scoring, links, sharing, saved best and XP.');
