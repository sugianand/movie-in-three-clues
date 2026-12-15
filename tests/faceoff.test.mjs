import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies,activeMovieIds} from '../lib/game.ts';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {poolIndices} from '../lib/practice.ts';
import {cleanCap,clueLeaks} from '../lib/cap.ts';
import {shareCardAlt} from '../lib/share-card.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {botLevels,botPlan,buildFaceoffDeck,foCardData,foClueMs,foDeckSize,foDefaults,foNameMax,foNext,foOver,foPick,foRoundMs,foSettled,foShareText,foStage,foTimeout,foTug,foWinner,parseFoPrefs,roundsWon,startFaceoff} from '../lib/faceoff.ts';

const posters=posterMap(buildPosterIndex(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)))),movies,activeMovieIds);
for(const pool of ['mixed','indian','hollywood','tv']){
 const ids=poolIndices(pool,'all',i=>posters.has(i));
 for(const seed of ['abcd','k3f9a2','zz99zz']){
  const deck=buildFaceoffDeck(ids,movies,seed),spots=[0,0,0,0];
  assert.equal(deck.length,foDeckSize,`${pool} deck size ${deck.length}`);
  assert.deepEqual(deck,buildFaceoffDeck(ids,movies,seed));
  assert.equal(new Set(deck.map(r=>r.id)).size,deck.length,'each answer comes up once');
  for(const r of deck){
   assert.equal(new Set(r.options.map(o=>movies[o].title)).size,4);assert.ok(r.options.includes(r.id));spots[r.options.indexOf(r.id)]++;
   r.clues.forEach((c,i)=>{assert.ok(c&&movies[r.id].clues[i].startsWith(c.replace(/\.$/,'')));assert.doesNotMatch(c,/Title hint/);});
   assert.ok(!r.clues.some(c=>clueLeaks(movies[r.id],c)),'no clue names the title');
   for(const o of r.options)if(o!==r.id)for(const c of r.clues)assert.ok(cleanCap(movies[o],movies[r.id],c),'no clue also fits a wrong option');
  }
  assert.ok(Math.min(...spots)>=2,`the answer moves around: ${spots}`);
 }
}

// Clue timing.
assert.deepEqual([-5,0,foClueMs-1,foClueMs,foClueMs*2,foRoundMs,1e9].map(foStage),[0,0,0,1,2,2,2]);

// First right answer wins the round, earlier clues pay more, a wrong tap locks you out.
const deck=buildFaceoffDeck(poolIndices('mixed','all'),movies,'abcd'),wrong=r=>r.options.filter(o=>o!==r.id);
let m=startFaceoff(deck,1000);
assert.equal(foPick(m,0,-1,0),m,'only the four options count');assert.equal(foNext(m),m,'an open round cannot be skipped');
m=foPick(m,0,deck[0].id,0);
assert.deepEqual(m.scores,[300,0]);assert.ok(foSettled(m));assert.equal(foPick(m,1,deck[0].id,0),m,'too late');
m=foNext(m);assert.equal(m.pos,1);assert.deepEqual(m.picks,[null,null]);
m=foPick(m,0,wrong(deck[1])[0],0);assert.ok(!foSettled(m));assert.equal(foPick(m,0,deck[1].id,0),m,'locked out');
m=foPick(m,1,deck[1].id,1);assert.deepEqual(m.scores,[300,200]);assert.equal(m.log[1].clue,2);
m=foNext(m);m=foPick(foPick(m,0,wrong(deck[2])[0],0),1,wrong(deck[2])[1],2);
assert.ok(foSettled(m));assert.equal(m.log[2].winner,null);assert.equal(m.log[2].points,0);assert.deepEqual(m.scores,[300,200]);
m=foTimeout(foNext(m));assert.equal(m.log.length,4);assert.equal(foTimeout(m),m);
assert.ok(!foOver(m));
for(let i=0;i<3;i++){m=foNext(m);m=foPick(m,1,m.deck[m.pos].id,0);}
assert.deepEqual(m.scores,[300,1100]);assert.ok(foOver(m));assert.equal(foWinner(m),1);assert.equal(foNext(m),m,'a finished match stays finished');assert.equal(roundsWon(m,1),4);
// Running out of rounds ends it too.
assert.ok(foOver(foTimeout(startFaceoff(deck.slice(0,1),1000))));assert.equal(foWinner(startFaceoff(deck,1000)),null);

// The tug of war stays on screen and leans toward the leader.
assert.equal(foTug({scores:[0,0],target:500}),.5);assert.ok(foTug({scores:[300,0],target:500})>.5);assert.ok(foTug({scores:[0,9000],target:500})>=.1);

// Bots: repeatable, inside the round, and better at higher levels.
const rate=level=>deck.filter(r=>botPlan(r,level,'s1').option===r.id).length;
for(const b of botLevels)for(const r of deck){const p=botPlan(r,b.value,'s1');assert.deepEqual(p,botPlan(r,b.value,'s1'));assert.ok(p.at>=b.from&&p.at<=b.to&&p.at<foRoundMs);assert.ok(r.options.includes(p.option));}
assert.ok(rate('brutal')>rate('chill'));

// Saves, sharing and XP.
for(const bad of [null,'nope','null','[]','{"rival":"x","target":7,"pool":"y","names":[4]}'])assert.deepEqual(parseFoPrefs(bad),foDefaults);
assert.deepEqual(parseFoPrefs(JSON.stringify({names:['Maya','x'.repeat(40)],rival:'brutal',pool:'tv',target:500})),{names:['Maya','x'.repeat(foNameMax)],rival:'brutal',pool:'tv',target:500});
const names=['Ana','Bo'],text=foShareText(m,names),card=JSON.stringify(foCardData(m,names));
assert.match(text,/🟦🟪⬛⬛🟪🟪🟪/u);assert.match(text,/Bo takes it/);
for(const r of m.log)assert.ok(!text.includes(movies[r.round.id].title)&&!card.includes(r.round.clues[0]));
assert.match(shareCardAlt(foCardData(m,names)),/1100 points/);
const event={kind:'faceoff',id:'faceoff:1',at:Date.UTC(2026,0,1,12),won:true,solves:4};
assert.equal(xpForEvent(event),82);const once=applyEvent(emptyProgression(),event);assert.equal(once.state.xp,82);assert.ok(applyEvent(once.state,event).award.duplicate);
console.log('PASS: Face-Off decks, fairness, scoring, lockouts, bots, saves and sharing.');
