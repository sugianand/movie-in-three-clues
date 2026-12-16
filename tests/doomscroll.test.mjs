import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies} from '../lib/game.ts';
import {cleanCap} from '../lib/cap.ts';
import {plotFor,sameWorld} from '../lib/left-on-read.ts';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {poolIndices} from '../lib/practice.ts';
import {peopleOf,rsBank,sameFranchise} from '../lib/redstring.ts';
import {parseChallenge} from '../lib/rewind.ts';
import {shareCardAlt} from '../lib/share-card.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {answerPost,batteryAt,buildFeed,dieOut,dsBest,dsBigCharge,dsCalmFeed,dsCalmMiss,dsCardData,dsChallengeUrl,dsCharge,dsClock,dsDawn,dsDrain,dsEnding,dsFeed,dsFinished,dsGrace,dsHits,dsHourLine,dsLikes,dsMiss,dsMultiplier,dsShareText,dsSkip,dsStrips,nextPost,parseDsBests,saveDsBest,screenTime,settled,startScroll} from '../lib/doomscroll.ts';

const posters=posterMap(buildPosterIndex(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)))),movies,movies.keys());
const has=i=>posters.has(i),credits=new Map(rsBank.map(t=>[`${t.title}|${t.year}`,t])),creditsOf=m=>credits.get(`${m.title}|${m.year}`);
const deal=(pool,seed,size)=>buildFeed(poolIndices(pool,'all',has),[...posters.keys()].filter(i=>pool==='mixed'?movies[i].region!=='tv':movies[i].region===pool),movies,seed,size);

// Every pool deals a full feed, and every post has exactly one right answer.
const kinds=new Set();
for(const pool of ['mixed','indian','hollywood','tv'])for(const seed of ['abcd','k3f9a2','zz77','m2n4p6']){
 const feed=deal(pool,seed);
 assert.equal(feed.length,dsFeed,`${pool}.${seed}`);
 assert.deepEqual(feed.slice(0,3).map(p=>p.kind),['zoom','first','emoji']);
 feed.forEach((p,n)=>{
  kinds.add(p.kind);
  const at=`${pool}.${seed} #${n} ${p.kind}`,ids=p.options.map(o=>o.id),right=movies[ids[p.answer]];
  assert.equal(p.charger,(n+1)%10===0,at);
  if(n)assert.notEqual(p.kind,feed[n-1].kind,at);
  assert.equal(new Set(p.options.map(o=>o.label)).size,p.options.length,at);
  assert.ok(p.answer>=0&&p.answer<p.options.length&&p.fact&&p.ask,at);
  for(const i of [...p.posters,...ids.filter(i=>i!==undefined)])assert.ok(has(i),at);
  if(p.kind==='zoom'||p.kind==='glitch'||p.kind==='emoji'||p.kind==='clue'){
   assert.equal(ids.length,4);
   for(const i of ids)if(i!==ids[p.answer]){assert.equal(movies[i].region,right.region,at);assert.ok(!sameWorld(movies[i],right)&&!sameFranchise(movies[i].title,right.title),at);}
  }
  if(p.kind==='zoom'||p.kind==='glitch')assert.deepEqual(p.posters,[ids[p.answer]]);
  if(p.kind==='glitch'){assert.deepEqual([...p.strips].sort(),Array.from({length:dsStrips},(_,i)=>i));assert.ok(p.strips.some((s,i)=>s!==i));}
  if(p.kind==='emoji')assert.ok(plotFor(right).includes(p.text),at);
  if(p.kind==='clue'){assert.ok(right.clues.some(c=>c.startsWith(p.text.slice(0,-1))),at);for(const i of ids)if(movies[i]!==right)assert.ok(cleanCap(movies[i],right,p.text),at);}
  if(p.kind==='first'){const other=movies[ids[1-p.answer]];assert.ok(other.year-right.year>=3,at);assert.equal(other.region,right.region);}
  if(p.kind==='cast'){const name=p.ask.replace('Tap the one starring ','');assert.ok(creditsOf(right).cast.includes(name),at);for(const i of ids)if(movies[i]!==right)assert.ok(!peopleOf(creditsOf(movies[i])).has(name),at);}
  if(p.kind==='link'){assert.equal(p.posters.length,3);for(const o of p.options){const inAll=p.posters.filter(i=>creditsOf(movies[i]).cast.includes(o.label)).length;assert.equal(inAll,o===p.options[p.answer]?3:0,at);}}
  if(p.kind==='cap'){const real=movies[p.posters[0]].clues.some(c=>c.startsWith(p.text.slice(0,-1)));assert.equal(p.answer,real?0:1,at);}
 });
}
assert.equal(kinds.size,8);
assert.deepEqual(deal('mixed','abcd'),deal('mixed','abcd'));
assert.notDeepEqual(deal('mixed','abcd'),deal('mixed','abce'));
assert.deepEqual(deal('tv','abcd',dsCalmFeed),deal('tv','abcd').slice(0,dsCalmFeed),'the short feed is the start of the long one');

// Battery: free reading time, then a drain that speeds up, and charge that never passes 100.
const posts=Array.from({length:25},(_,i)=>({kind:'zoom',ask:'?',posters:[0],options:[{label:'a',id:0},{label:'b',id:1}],answer:0,look:[50,30],strips:[],charger:i===9,fact:'f'}));
let r=startScroll('mixed','abcd',posts);
const grace=dsGrace(posts[0]);
assert.equal(batteryAt(r,grace),100);
assert.equal(batteryAt(r,grace+1000),100-dsDrain(0));
assert.ok(dsDrain(40)>dsDrain(0)&&dsGrace({kind:'clue'})>grace);
assert.equal(batteryAt(r,1e6),0);
assert.equal(answerPost(r,0,grace+1000).battery,100,'charge is capped');
assert.equal(answerPost(r,1,grace).battery,100-dsMiss);
assert.equal(answerPost(r,-1,grace).battery,100-dsSkip);
assert.equal(answerPost(r,5,0),r);
const tooLate=answerPost(r,0,1e6);assert.ok(tooLate.over&&tooLate.log.length===0&&tooLate.battery===0&&!dsFinished(tooLate));
assert.equal(nextPost(r),r,'an open post cannot be passed for free');

// Likes: speed pays, streaks multiply, a miss or a skip resets.
assert.equal(dsLikes(posts[0],0,1,false),200);assert.equal(dsLikes(posts[0],60000,1,false),100);assert.equal(dsLikes(posts[0],0,1,true),100);
assert.deepEqual([1,4,5,10,20,99].map(dsMultiplier),[1,1,2,3,5,5]);
for(let i=0;i<9;i++)r=nextPost(answerPost(r,0,grace));
assert.equal(r.pos,9);assert.equal(r.streak,9);
const weak={...r,battery:40};assert.equal(answerPost(weak,0,0).battery,40+dsBigCharge,'every tenth post is a charger');assert.equal(answerPost({...weak,pos:8,log:r.log.slice(0,8)},0,0).battery,40+dsCharge);
const missed=answerPost(r,1,0);assert.equal(missed.streak,0);assert.equal(missed.bestStreak,9);assert.ok(settled(missed)&&!settled(nextPost(missed)));
assert.equal(answerPost(missed,0,0),missed,'one answer a post');assert.equal(batteryAt(missed,1e6),missed.battery,'nothing drains during the verdict');
const dead=answerPost({...r,battery:dsMiss},1,0);assert.ok(dead.over&&!dsFinished(dead));assert.equal(nextPost(dead),dead);
assert.equal(dieOut(dead),dead);

// Calm: no drain, a fixed length, only mistakes cost battery, and the last post ends it.
let c=startScroll('tv','abcd',[...posts,...posts],true);assert.equal(c.posts.length,dsCalmFeed);
assert.equal(batteryAt(c,1e9),100);assert.equal(answerPost(c,1,1e9).battery,100-dsCalmMiss);
while(!c.over)c=nextPost(answerPost(c,0,1e9));
assert.ok(dsFinished(c));assert.equal(dsHits(c),dsCalmFeed);assert.match(dsEnding(c),/finished the feed/);

// The night runs from 11 PM, four minutes a post.
assert.deepEqual([0,14,15,30,60,150].map(dsClock),['11:00 PM','11:56 PM','12:00 AM','1:00 AM','3:00 AM','9:00 AM']);
assert.ok(dsHourLine(15)&&!dsHourLine(16));assert.equal(dsDawn(0),0);assert.equal(dsDawn(150),1);

// Results, bests, links, share text and XP.
const times=screenTime({posts:[{...posts[0]},{...posts[0],kind:'cap'},{...posts[0]}],log:[{mark:'hit',likes:1,pick:0},{mark:'skip',likes:0,pick:-1},{mark:'miss',likes:0,pick:1}]});
assert.deepEqual(times,[{kind:'zoom',right:1,seen:2},{kind:'cap',right:0,seen:1}]);
const saved=saveDsBest({},missed);assert.ok(saved.isBest);assert.equal(dsBest(saved.bests,'mixed',false),missed.likes);assert.equal(dsBest(saved.bests,'mixed',true),0);
assert.deepEqual(parseDsBests(JSON.stringify({bests:saved.bests})),saved.bests);assert.deepEqual(parseDsBests('nope'),{});assert.deepEqual(parseDsBests('{"bests":{"mixed":-4,"tv":"9"}}'),{});
assert.deepEqual(parseChallenge(new URL(dsChallengeUrl(missed)).searchParams.get('scroll')),{pool:'mixed',seed:'abcd',target:missed.likes});
assert.equal(new URL(dsChallengeUrl(c)).searchParams.get('calm'),'1');
assert.match(dsShareText(dead),/Phone died at 11:40 PM/);
assert.equal(dsCardData(missed,true).cells.length,10);assert.match(shareCardAlt(dsCardData(missed,true)),/10 posts shown/);
const event={kind:'scroll',id:'scroll:1',at:Date.now(),hits:30,streak:12};
assert.equal(xpForEvent(event),5+90+24);
assert.ok(applyEvent(emptyProgression(),event));
console.log('doomscroll tests passed');
