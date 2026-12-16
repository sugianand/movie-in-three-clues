import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {xpForEvent} from '../lib/progression.ts';
import {peopleOf} from '../lib/redstring.ts';
import {shareCardAlt} from '../lib/share-card.ts';
import {ask,buildWeb,dealRoute,finishHop,goodNames,hereOf,hop,hopCardData,hopDareText,hopLink,hopPoints,hopShareText,hopsTo,maxGhost,packOpen,parseHopLink,parseHopSave,placeAt,routeKey,sharedBy,shLevels,shortestRoute,shUrl,startHop,trendOf,unpackOpen} from '../lib/star-hop.ts';
import {wmBank} from '../lib/warmer.ts';

const sources=JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)));
const pictured=posterMap(buildPosterIndex(sources),wmBank,wmBank.map((_,i)=>i));
const web=buildWeb(pictured.keys()),idOf=title=>wmBank.findIndex(t=>t.title===title),value=link=>link.slice(shUrl.length);

// One connected web, and every link in it is a real shared credit.
assert.ok(web.ids.length>700);
const reach=hopsTo(web,web.ids[0]);
for(const id of web.ids){
 assert.ok(pictured.has(id));assert.ok(reach.has(id),wmBank[id].title);assert.ok(web.namesOf(id).length);
 for(const p of web.namesOf(id)){const films=web.filmsOf(p);assert.ok(films.length>1);for(const f of films)assert.ok(peopleOf(wmBank[f]).has(p),`${p} in ${wmBank[f].title}`);}
 for(const n of web.near(id))assert.ok(sharedBy(web,id,n).length&&web.near(n).includes(id));
}

// Dealt routes are the promised length, the same for the same seed, and stay away from recent ones.
for(const l of shLevels){
 const seen=new Set();
 for(let s=0;s<150;s++){
  const r=dealRoute(web,l.value,`s${s}`),d=hopsTo(web,r.to).get(r.from);
  assert.ok(d>=l.par[0]&&d<=l.par[1],`${l.value} ${d}`);assert.deepEqual(dealRoute(web,l.value,`s${s}`),r);seen.add(routeKey(r));
  if(l.value==='india')assert.ok([r.from,r.to].every(i=>wmBank[i].region==='indian'));
  if(l.value==='cross')assert.deepEqual([wmBank[r.from].region,wmBank[r.to].region],['indian','hollywood']);
  assert.notEqual(routeKey(dealRoute(web,l.value,`s${s}`,[routeKey(r)])),routeKey(r));
 }
 assert.ok(seen.size>100,`${l.value} repeats itself`);
}

// Shortest routes fly, land and score full marks. The navigator always has an answer.
const fly=(route,steps,calm=false)=>steps.reduce((r,s,i)=>hop(web,r,s.via,s.id,(i+1)*4),startHop(route,calm));
for(let s=0;s<120;s++){
 const route=dealRoute(web,shLevels[s%4].value,`f${s}`),d=hopsTo(web,route.to),par=d.get(route.from),steps=shortestRoute(web,route.from,route.to);
 assert.equal(steps.length,par);
 let r=startHop(route,true);
 for(const x of steps){assert.ok(goodNames(web,d,hereOf(r)).includes(x.via));r=hop(web,r,x.via,x.id);}
 assert.equal(r.end,'there');assert.equal(hopPoints(r,par),1000);assert.ok(trendOf(d,r).every(t=>t===1));
 const quick=fly(route,steps);assert.ok(hopPoints(quick,par)>1000&&hopPoints(quick,par)<=1500);
 // The whole flight fits in a link, and comes back the same.
 const back=parseHopLink(web,value(hopLink(route,quick)));
 assert.deepEqual(back.route,route);assert.deepEqual(back.ghost.steps.map(x=>[x.id,x.at]),quick.steps.map(x=>[x.id,x.at]));assert.equal(hopPoints(back.ghost,par),hopPoints(quick,par));
 assert.deepEqual(placeAt(d,quick,0),{hops:0,left:par});assert.deepEqual(placeAt(d,quick,5),{hops:1,left:par-1});assert.equal(placeAt(d,quick,999).left,0);
}

// Rules
const jaws=idOf('Jaws'),inter=idOf('Interstellar'),route={from:jaws,to:inter,level:'long'},start=startHop(route),ryan=idOf('Saving Private Ryan'),d=hopsTo(web,inter),par=d.get(jaws);
for(const [via,id] of [['Tom Hanks',ryan],['Steven Spielberg',inter],['Steven Spielberg',jaws],['Nobody',ryan],['Steven Spielberg',-1]])assert.equal(hop(web,start,via,id),start);
const one=hop(web,start,'Steven Spielberg',ryan,5);assert.equal(hereOf(one),ryan);assert.equal(one.secs,5);
const two=hop(web,hop(web,one,'Steven Spielberg',jaws,6),'Steven Spielberg',ryan,7);assert.deepEqual(trendOf(d,two),[1,-1,1]);
const asked=ask(ask(one));assert.deepEqual(asked.asked,[1]);assert.equal(hopPoints({...one,calm:true},par)-hopPoints({...asked,calm:true},par),100);
const slow={...one,steps:Array(40).fill(one.steps[0]),secs:9999,end:'there'};assert.equal(hopPoints(slow,par),100,'never less than the floor');
assert.equal(hopPoints({...one,end:'quit'},par),0);assert.equal(hop(web,{...one,end:'quit'},'Tom Hanks',idOf('Cast Away')).steps.length,1);

// Links nobody should trust
for(const junk of [null,'','1','broken','a.b.long',`${value(hopLink(route)).replace('.long','.nope')}`,value(hopLink({...route,to:jaws})),'x'.repeat(900)])assert.equal(parseHopLink(web,junk),null,String(junk));
const base=value(hopLink(route)),far=value(hopLink(route,fly(route,shortestRoute(web,jaws,inter))));
for(const tail of ['.t0.zzzz_1','.t0','.x9.aaaa_1',`.t0.${base.split('.')[1]}_4`,`${far.slice(base.length).replace(/_\w+$/,'_0')}`])assert.equal(parseHopLink(web,base+tail).ghost,null,tail);
assert.ok(!value(hopLink(route,{...slow,steps:Array(maxGhost+1).fill(one.steps[0])})).includes('_'));
assert.ok(!hopLink(route,one).includes('_'),'a flight that never landed is not a ghost');

// Saves: a flight picks up where it stopped, and broken ones are dropped.
const ghost=parseHopLink(web,far).ghost,save={...parseHopSave(null),open:packOpen(asked,ghost)},kept=parseHopSave(JSON.stringify(save));
assert.deepEqual(unpackOpen(web,kept.open).run,asked);assert.equal(unpackOpen(web,kept.open).ghost.steps.length,ghost.steps.length);
assert.equal(unpackOpen(web,{...kept.open,steps:[['zzzz','Tom Hanks',3]]}),null);assert.equal(unpackOpen(web,{...kept.open,steps:[5]}),null);assert.equal(unpackOpen(web,null),null);
for(const bad of ['','{','null','[]','5','{"bests":7,"open":{"link":4}}','{"level":"x","seen":3,"bests":{"quick":-4},"open":{"steps":[]}}']){const s=parseHopSave(bad);assert.equal(s.level,'quick');assert.deepEqual(s.bests,{});assert.equal(s.open,null);}
const done=fly(route,shortestRoute(web,jaws,inter)),first=finishHop(save,done,par);
assert.ok(first.isBest);assert.equal(first.save.open,null);assert.equal(first.save.flown,1);
assert.equal(finishHop({...first.save,bests:{}},done,par).isBest,false,'a second go at the same route sets no best');
assert.equal(finishHop(save,{...done,route:{...route,level:'me'}},par).isBest,false);

// Sharing names the two ends and nothing in between.
for(const text of [hopShareText(web,done),hopShareText(web,{...one,end:'quit'}),hopDareText(route)]){
 assert.ok(text.includes('Jaws')&&text.includes('Interstellar'));
 for(const s of done.steps.slice(0,-1)){assert.ok(!text.includes(wmBank[s.id].title));assert.ok(!text.includes(s.via));}
}
assert.match(hopShareText(web,done),/Race my flight/);assert.match(hopShareText(web,slow),/Same route, your turn/);
const card=hopCardData(web,done,true);assert.equal(card.cells.length,par);assert.equal(card.badge,'NEW BEST');assert.match(shareCardAlt(card),/hops shown/);
const xp=o=>xpForEvent({kind:'hop',id:'hop:x',at:1,found:true,points:1000,friend:false,...o});
assert.ok(xp({})>xp({points:100})&&xp({points:100})>xp({friend:true})&&xp({friend:true})>xp({found:false}));
console.log('star-hop: ok');
