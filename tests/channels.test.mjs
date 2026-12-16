import assert from 'node:assert/strict';
import {channelById,channelGroups,channelNumber,channelOfEvent,channels,channelsIn,firstChannel,stepChannel,surfMinStops,surfPlan,watchedFrom} from '../lib/channels.ts';
import {emptyProgression} from '../lib/progression.ts';
import {seededRng} from '../lib/rewind.ts';

// Every channel is its own game with its own link and number.
assert.equal(new Set(channels.map(c=>c.id)).size,channels.length);
assert.equal(new Set(channels.map(c=>c.query)).size,channels.length);
assert.equal(channelNumber('rooms'),'01');assert.equal(channelNumber('practice'),String(channels.length));
assert.ok(channelById(firstChannel));
// Names must not repeat the hero links, which the browser tests find by name.
for(const c of channels){
 assert.match(c.query,/^\?[a-z]+=1$/);assert.ok(c.groups.length);
 assert.doesNotMatch(`${c.name} ${c.tag} ${c.line}`,/play with friends|daily premiere|practice solo/i);
}

// Filters
assert.equal(channelsIn('all').length,channels.length);
assert.deepEqual(channelsIn('friends').map(c=>c.id),['rooms','take','seen','fuse','tic','main','faceoff']);
assert.deepEqual(channelsIn('daily').map(c=>c.id).sort(),['daily','rewind','scratch','string']);
for(const g of channelGroups)assert.ok(channelsIn(g.id).length>1,`${g.id} needs something to surf`);

// Up and down wrap round, and stay inside the filter.
assert.equal(stepChannel(channels,'practice',1),'rooms');assert.equal(stepChannel(channels,'rooms',-1),'practice');
assert.equal(stepChannel(channelsIn('friends'),'rooms',1),'take');assert.equal(stepChannel(channelsIn('friends'),'cap',1),'rooms');

// Play history comes from the progression log.
assert.equal(channelOfEvent('scroll:123'),'scroll');assert.equal(channelOfEvent('bo:abc:123:tour'),'box');
assert.equal(channelOfEvent('p1765848000000:3'),'practice');assert.equal(channelOfEvent('r1765848000000'),'practice');
assert.equal(channelOfEvent('d:2026-12-16'),'daily');assert.equal(channelOfEvent('rw:2026-12-16'),'rewind');
for(const other of ['df:2026-12-16','qf:a:1','constructor:1','toString','r','pk:1',''])assert.equal(channelOfEvent(other),null,other);
const empty=emptyProgression();
assert.deepEqual([watchedFrom(empty).last,watchedFrom(empty).played.size],[null,0]);
const seen=watchedFrom({...empty,events:['cap:1','rs:2026-12-16','df:2026-12-16'],stats:{...empty.stats,matches:2,practiceRuns:1}});
assert.equal(seen.last,'string');assert.deepEqual([...seen.played].sort(),['cap','practice','rooms','string']);

// Surfing: forward, slowing down, never back where it started, unplayed games first.
for(const g of channelGroups){
 const list=channelsIn(g.id);
 for(let s=0;s<120;s++){
  const from=list[s%list.length].id,plan=surfPlan(list,from,new Set(),seededRng(`surf-${s}`));
  assert.ok(plan.length>=surfMinStops&&plan.length<surfMinStops+list.length);
  assert.notEqual(plan.at(-1).id,from);
  plan.reduce((at,stop)=>{assert.equal(stop.id,stepChannel(list,at,1));return stop.id;},from);
  plan.reduce((w,stop)=>{assert.ok(stop.wait>=w);return stop.wait;},0);
  assert.ok(plan.reduce((t,x)=>t+x.wait,0)<4500,'a surf stays short');
 }
}
const allBut=id=>new Set(channels.map(c=>c.id).filter(c=>c!==id));
for(let s=0;s<40;s++)assert.equal(surfPlan(channels,'cap',allBut('read'),seededRng(`f${s}`)).at(-1).id,'read');
const landed=new Set(Array.from({length:400},(_,s)=>surfPlan(channels,'cap',allBut('cap'),seededRng(`g${s}`)).at(-1).id));
assert.equal(landed.size,channels.length-1,'with nothing new left, anything but the current channel can come up');
assert.deepEqual(surfPlan([channels[0]],'rooms',new Set(),()=>0),[]);
assert.ok(surfPlan(channels,'cap',new Set(),()=>.9999999999).length);
console.log('channels: ok');
