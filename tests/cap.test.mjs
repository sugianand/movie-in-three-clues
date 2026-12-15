import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies,activeMovieIds} from '../lib/game.ts';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {poolIndices} from '../lib/practice.ts';
import {parseChallenge} from '../lib/rewind.ts';
import {shareCardAlt} from '../lib/share-card.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {buildCapDeck,callCard,capBonusMs,capCardData,capDeckMax,capHits,capMissMs,capMultiplier,capRemaining,capShareText,capStartMs,capToNext,cleanCap,parseCapBests,saveCapBest,startCap,swipeCall} from '../lib/cap.ts';

const find=t=>movies.find(m=>m.title===t);
// A borrowed clue has to be plainly false: never a sequel, a shared character, or the other half of the bank.
assert.ok(!cleanCap(find('Aliens'),find('Alien'),find('Alien').clues[0]));
assert.ok(!cleanCap(find('Iron Man 3'),find('Iron Man'),find('Iron Man').clues[1]));
assert.ok(!cleanCap(find('Avengers: Endgame'),find('Iron Man'),find('Iron Man').clues[2]),'both have Tony Stark');
assert.ok(!cleanCap(find('Titanic'),find('Sholay'),find('Sholay').clues[0]));
assert.ok(!cleanCap(find('Titanic'),find('Titanic'),find('Titanic').clues[0]));
assert.ok(cleanCap(find('Gladiator'),find('Finding Nemo'),find('Finding Nemo').clues[1]));

// Every pool deals a full, fair, repeatable deck.
const posters=posterMap(buildPosterIndex(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)))),movies,activeMovieIds);
const tidy=c=>c.replace(/\.\.$/,'.');
for(const pool of ['mixed','indian','hollywood','tv']){
 const ids=poolIndices(pool,'all',i=>posters.has(i));
 for(const seed of ['abcd','k3f9a2','zz99zz']){
  const deck=buildCapDeck(ids,movies,seed),cap=deck.filter(c=>!c.real);
  assert.ok(deck.length>=90&&deck.length<=capDeckMax,`${pool} deck size ${deck.length}`);
  assert.deepEqual(deck,buildCapDeck(ids,movies,seed));
  assert.equal(new Set(deck.map(c=>movies[c.id].title)).size,deck.length,'each title shows once');
  assert.ok(cap.length/deck.length>.35&&cap.length/deck.length<.65,`${pool} cap share`);
  assert.equal(new Set(cap.map(c=>c.clue)).size,cap.length,'no borrowed clue twice');
  for(let i=3;i<deck.length;i++)assert.ok(new Set(deck.slice(i-3,i+1).map(c=>c.real)).size>1,'never four alike in a row');
  for(const c of deck){
   const own=movies[c.id].clues.map(tidy),from=movies[c.from].clues.map(tidy);
   assert.ok(from.includes(c.clue));assert.equal(c.real,own.includes(c.clue));assert.equal(c.real,c.from===c.id);
   assert.doesNotMatch(c.clue,/Title hint/);
   if(!c.real)assert.ok(cleanCap(movies[c.id],movies[c.from],c.clue));
  }
 }
 assert.notDeepEqual(buildCapDeck(ids,movies,'abcd'),buildCapDeck(ids,movies,'abce'));
}

// Scoring: streaks climb to x4, five in a row buys time, a miss costs time and the streak.
assert.deepEqual([0,1,2,3,5,6,9,10,40].map(capMultiplier),[1,1,1,2,2,3,3,4,4]);
assert.deepEqual([0,2,3,5,6,9,10].map(capToNext),[3,1,3,1,4,1,0]);
const deck=buildCapDeck(poolIndices('mixed','all',i=>posters.has(i)),movies,'abcd');
let run=startCap('mixed','abcd',deck);
for(let i=0;i<10;i++)run=callCard(run,run.deck[run.pos].real);
assert.equal(run.points,100*2+200*3+300*4+400);assert.equal(run.bestStreak,10);assert.equal(run.timeMs,capStartMs+2*capBonusMs);
run=callCard(run,!run.deck[run.pos].real);
assert.equal(run.streak,0);assert.equal(run.bestStreak,10);assert.equal(run.timeMs,capStartMs+2*capBonusMs-capMissMs);assert.equal(capHits(run),10);assert.equal(run.answers.at(-1).gain,0);
assert.equal(capRemaining(run,1000,1000),run.timeMs);assert.equal(capRemaining(run,0,1e9),0);
const spent=startCap('mixed','s',[]);assert.equal(callCard(spent,true),spent,'an empty deck takes no calls');

// Swipes: far enough or quick enough counts, scrolls and nudges do not.
assert.equal(swipeCall(140,10,600,390),true);assert.equal(swipeCall(-140,10,600,390),false);
assert.equal(swipeCall(60,4,80,390),true);assert.equal(swipeCall(40,4,600,390),null);assert.equal(swipeCall(120,300,200,390),null);assert.equal(swipeCall(0,0,50,390),null);

// Saves, links, sharing.
assert.deepEqual(parseCapBests('{"bests":{"mixed":900.7,"tv":-2,"x":5,"indian":"9"}}'),{mixed:900});
for(const bad of ['nope','null','[]',null])assert.deepEqual(parseCapBests(bad),{});
const best=saveCapBest({},'tv',500);assert.ok(best.isBest);assert.ok(!saveCapBest(best.bests,'tv',500).isBest);assert.ok(!saveCapBest({},'tv',0).isBest);
const text=capShareText(run),link=/\?cap=(\S+)/.exec(text)[1];
assert.deepEqual(parseChallenge(link),{pool:'mixed',seed:'abcd',target:run.points});
for(const c of run.answers)assert.ok(!text.includes(c.card.clue)&&!JSON.stringify(capCardData(run,true)).includes(c.card.clue));
assert.match(shareCardAlt(capCardData(run,true)),/11 calls shown/);
const event={kind:'cap',id:'cap:1',at:Date.UTC(2026,0,1,12),hits:10,bestStreak:10};
assert.equal(xpForEvent(event),100);const once=applyEvent(emptyProgression(),event);assert.equal(once.state.xp,100);assert.ok(applyEvent(once.state,event).award.duplicate);
console.log('PASS: Cap or No Cap decks, fairness guards, scoring, swipes, saves, links and sharing.');
