import assert from 'node:assert/strict';
import {activeMovieIds,movies} from '../lib/game.ts';
import {poolIndices,practicePools} from '../lib/practice.ts';
import {emptyProgression,applyEvent,xpForEvent} from '../lib/progression.ts';
import {parseChallenge,seededRng} from '../lib/rewind.ts';
import {clueLeaks} from '../lib/cap.ts';
import {apart,cwBest,cwCardData,cwChallengeUrl,cwEmptied,cwGain,cwHits,cwMachines,cwMultiplier,cwOrders,cwPerfect,cwPit,cwShareText,dealClaw,grabClaw,isGold,machineOf,missClaw,parseCwBests,pitAt,saveCwBest,startClaw} from '../lib/claw.ts';
import {addBall,ballR,kick,pitW,reachable,stepPit,under} from '../lib/claw-physics.ts';
import {channelOfEvent} from '../lib/channels.ts';

// Dealing: full pits, fair orders, no repeats, same seed same machine.
for(const {value:pool} of practicePools){
 const ids=poolIndices(pool,'all');
 for(let s=0;s<12;s++){
  const d=dealClaw(ids,movies,`s${s}`);
  assert.equal(d.start.length,cwPit,pool);assert.equal(d.orders.length,cwOrders,pool);
  const all=[...d.start,...d.orders.map(o=>o.refill)];assert.equal(new Set(all.map(i=>movies[i]?.title)).size,all.length,`${pool} repeats`);
  for(const [n,o] of d.orders.entries()){
   const pit=pitAt(d,n);assert.equal(pit.length,cwPit);assert.ok(pit.filter(i=>d.gold.includes(i)).length<=1);assert.ok(pit.includes(o.id));assert.ok(activeMovieIds.includes(o.id));
   assert.equal(o.clues.length,3);assert.ok(!o.clues.slice(0,2).some(c=>clueLeaks(movies[o.id],c))&&!o.clues.some(c=>/Title hint/.test(c)));
   for(const other of pit)if(other!==o.id)assert.ok(apart(movies[o.id],movies[other]),`${movies[o.id].title} / ${movies[other].title}`);
  }
 }
 assert.deepEqual(dealClaw(ids,movies,'same'),dealClaw(ids,movies,'same'));
 assert.notDeepEqual(dealClaw(ids,movies,'same').start,dealClaw(ids,movies,'other').start);
}
// A run
const deal=dealClaw(poolIndices('mixed','all'),movies,'abcd'),plain={...deal,gold:[]};
let r=startClaw('mixed','abcd',plain);
const right=(x,clue=0)=>grabClaw(x,x.deal.orders[x.order].id,clue);
const wrongId=x=>pitAt(x.deal,x.order).find(i=>i!==x.deal.orders[x.order].id&&!x.wrong.includes(i));
assert.equal(cwMultiplier(2),1);assert.equal(cwMultiplier(3),2);assert.equal(cwMultiplier(6),3);assert.equal(cwGain(0,6,true),1800);
r=right(r);assert.equal(r.points,300);assert.equal(r.order,1);
r=right(r,1);assert.equal(r.points,500);
r=right(r,2);assert.equal(r.points,700,'third in a row doubles');
const beforePerfect=r;r=right(r);assert.equal(r.points,700+600+cwPerfect);assert.equal(r.perfect,1);assert.equal(r.coins,3,'coins are capped');
// Wrong grabs cost a coin and the streak, keep the order open, and cannot be repeated.
const w=wrongId(beforePerfect);let bad=grabClaw(beforePerfect,w,0);
assert.equal(bad.coins,2);assert.equal(bad.streak,0);assert.equal(bad.order,3);assert.equal(grabClaw(bad,w,0),bad);assert.equal(grabClaw(bad,-5,0),bad);
bad=right(bad);assert.equal(bad.points,1000,'no perfect bonus after a wrong grab');assert.equal(bad.coins,2);
for(let i=0;i<4;i++)bad=right(bad);assert.equal(bad.coins,3,'a perfect machine gives a coin back');
// Running out
let gone=missClaw(missClaw(startClaw('mixed','abcd',plain)));assert.equal(gone.coins,1);assert.equal(gone.order,2);assert.ok(!gone.over);
gone=missClaw(gone);assert.ok(gone.over&&!cwEmptied(gone));assert.equal(gone.log.length,3);assert.equal(missClaw(gone),gone);assert.equal(right(gone),gone);
assert.ok(startClaw('mixed','a',{start:[],orders:[],gold:[]}).over,'an empty machine never opens');
let lost=startClaw('mixed','abcd',plain);for(let i=0;i<3;i++)lost=grabClaw(lost,wrongId(lost),0);
assert.ok(lost.over);assert.equal(lost.log.length,1);assert.equal(lost.log[0].wrong.length,3);
// The whole machine
let full=startClaw('mixed','abcd',deal);while(!full.over)full=right(full);
assert.ok(cwEmptied(full));assert.equal(cwHits(full),cwOrders);assert.equal(full.perfect,cwMachines.length);
assert.equal(machineOf(0),0);assert.equal(machineOf(999),cwMachines.length-1);assert.ok(isGold(plain,cwOrders-1,0)&&!isGold(plain,0,0));
// Sharing never names a title
const text=cwShareText(full);for(const o of deal.orders)assert.ok(!text.includes(movies[o.id].title));
assert.deepEqual(parseChallenge(new URL(cwChallengeUrl(full)).searchParams.get('claw')),{pool:'mixed',seed:'abcd',target:full.points});
assert.equal(new URL(cwChallengeUrl({...full,still:true})).searchParams.get('still'),'1');
assert.equal(cwCardData(full,true).cells.length,cwOrders);
// Bests
assert.deepEqual(parseCwBests('nope'),{});assert.deepEqual(parseCwBests('{"bests":{"mixed":5.5,"tv":-1,"x":3}}'),{mixed:5});
const saved=saveCwBest({mixed:10},{pool:'mixed',still:true,points:4});assert.ok(saved.isBest);assert.equal(cwBest(saved.bests,'mixed',false),10);
// XP
const ev={kind:'claw',id:'claw:1',at:1,hits:10,won:false};assert.equal(xpForEvent(ev),55);assert.equal(xpForEvent({...ev,hits:999,won:true}),5+120+30);
const once=applyEvent(emptyProgression(),ev);assert.ok(once.award.xp>=55&&applyEvent(once.state,ev).award.duplicate);
assert.equal(channelOfEvent('claw:1'),'claw');

// Physics: the pile stays in the box, stops moving, barely overlaps, and a kick can bring any capsule within reach.
for(const h of [400,540])for(let s=0;s<6;s++){
 const rng=seededRng(`pit${s}`),p={h,balls:[]};
 for(let i=0;i<cwPit;i++)addBall(p,i,ballR+rng()*(pitW-2*ballR),-ballR-i*60);
 const run=(n,lean=()=>0)=>{for(let i=0;i<n;i++)stepPit(p,lean(i));};
 const sane=()=>{for(const b of p.balls)assert.ok(Number.isFinite(b.x+b.y+b.a)&&b.x>=ballR-1&&b.x<=pitW-ballR+1&&b.y<=h-ballR+1);};
 run(720);sane();
 assert.ok(p.balls.every(b=>Math.hypot(b.x-b.px,b.y-b.py)<.12),'settles');
 assert.ok(Math.max(...p.balls.map(b=>Math.abs(b.a)))<.4,'posters end up upright');
 for(const a of p.balls)for(const b of p.balls)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>ballR*1.9,'no deep overlap');
 assert.ok(Math.min(...p.balls.map(b=>b.y))>h-ballR*7,'leaves the claw its headroom');
 for(let id=0;id<cwPit;id++){
  let tries=0;while(!reachable(p.balls,id,.36)&&tries<25){kick(p,rng,1,[id,(id+3)%cwPit,(id+5)%cwPit]);run(200);sane();tries++;}
  assert.ok(tries<25,`capsule ${id} can be dug out`);
 }
 run(600,i=>Math.sin(i/90)*.5);sane();
}
assert.equal(under([],10),null);
const two=[{id:1,x:100,y:300},{id:2,x:120,y:240}];assert.equal(under(two,118).id,2);assert.equal(under(two,66).id,1);assert.equal(under(two,300),null);
console.log('claw: ok');
