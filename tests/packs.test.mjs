import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bestCards,buildPkCatalog,chasedSet,emptyPkSave,newestCards,packsEarned,parsePkSave,pkDryLimit,pkFinishes,pkOdds,pkShareText,pkStubsPerPack,ripPack,rollFinish,setOwned,syncPacks,xpToNextPack} from '../lib/packs.ts';
import {rsBank} from '../lib/redstring.ts';
import {seededRng} from '../lib/rewind.ts';

const cat=buildPkCatalog(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url),'utf8')));

/* Catalog: every card has a poster file, sets come from real credits */
assert.ok(cat.slugs.length>800);
for(const s of cat.slugs)assert.ok(readFileSync(new URL(`../public/posters/${s}.webp`,import.meta.url)).length>0,s);
assert.ok(cat.sets.length>=20);assert.equal(new Set(cat.sets.map(s=>s.id)).size,cat.sets.length);
for(const set of cat.sets)for(const slug of set.slugs){
 const c=cat.cards.get(slug),t=rsBank.find(x=>x.title===c.title&&x.year===c.year);
 // Titles outside the snapshot come from the short hand-checked list, which is only ever used when there are no credits.
 if(t)assert.ok(set.role==='cast'?t.cast.includes(set.name):t.director.split(/\s*,\s*/).includes(set.name),`${set.name}: ${slug}`);
 else assert.equal(c.director,'',slug);
}
{const of=name=>cat.sets.find(s=>s.name===name).slugs.map(s=>cat.cards.get(s).title);
 for(const t of ['Memento','The Dark Knight','Inception','Interstellar','Oppenheimer'])assert.ok(of('Christopher Nolan').includes(t),t);
 assert.equal(of('S. S. Rajamouli').length,7);assert.ok(of('Lokesh Kanagaraj').includes('Vikram'));
 assert.ok(!of('Robin Williams').includes('Beauty and the Beast'));}

/* Odds add up and the roll lands where it should */
for(const o of Object.values(pkOdds))assert.equal(o.reduce((a,b)=>a+b,0),100);
assert.equal(rollFinish(pkOdds.card,0),0);assert.equal(rollFinish(pkOdds.card,.6799),0);assert.equal(rollFinish(pkOdds.card,.69),1);assert.equal(rollFinish(pkOdds.card,.91),2);assert.equal(rollFinish(pkOdds.card,1),3);
assert.equal(rollFinish(pkOdds.last,0),1);assert.equal(rollFinish(pkOdds.due,0),2);

/* Packs from XP and from the day */
const day='2026-12-15',first=syncPacks(emptyPkSave(),0,day);
assert.equal(first.packs,2);assert.equal(first.claimed,0);assert.equal(syncPacks(first,0,day),first,'nothing due, same object');
assert.equal(syncPacks(emptyPkSave(),150*4,day).packs,6);assert.equal(syncPacks(emptyPkSave(),1e6,day).packs,12,'old XP is capped');
assert.equal(syncPacks(first,149,day).packs,2);assert.equal(syncPacks(first,301,day).packs,4);
assert.equal(syncPacks(first,0,'2026-12-16').packs,3);assert.equal(syncPacks(first,0,'2026-12-20').packs,3,'free packs do not pile up');
assert.equal(syncPacks(first,0,'2026-12-14').packs,2,'turning the clock back pays nothing');
{const s=syncPacks(first,300,day);assert.equal(syncPacks(s,300,day),s);}
assert.equal(xpToNextPack(0),150);assert.equal(xpToNextPack(149),1);
assert.equal(packsEarned(150,10),1);assert.equal(packsEarned(149,10),0);assert.equal(packsEarned(320,200),2);

/* Ripping */
assert.equal(ripPack({...first,packs:0},cat,Math.random),null);
{
 const rng=seededRng('packs');let s={...first,packs:400},gold=0,run=0;const count=[0,0,0,0];
 for(let i=0;i<400;i++){
  const before=s,set=chasedSet(before,cat),had=setOwned(before,set),r=ripPack(before,cat,rng);
  assert.equal(r.pulls.length,5);assert.equal(new Set(r.pulls.map(p=>p.slug)).size,5);
  assert.ok(r.pulls.every((p,n)=>!n||p.finish>=r.pulls[n-1].finish),'best card last');
  assert.ok(r.pulls[4].finish>=1,'always a neon or better');
  if(had<set.slugs.length)assert.ok(setOwned(r.save,set)>had,'every pack moves the chased set');
  for(const p of r.pulls){count[p.finish]++;const was=before.cards[p.slug];assert.equal(p.status,!was?'new':p.finish>was.finish?'upgrade':'double');assert.ok(r.save.cards[p.slug].finish>=p.finish);assert.equal(p.stubs>0,!!was);}
  assert.equal(r.save.packs,before.packs-1+r.stubPacks+r.sets.length*2);assert.ok(r.save.stubs<pkStubsPerPack);
  run=r.pulls.some(p=>p.finish>=2)?0:run+1;assert.ok(run<=pkDryLimit,'a dry run ends');assert.equal(r.save.dry,run);
  gold+=r.pulls.filter(p=>p.finish===3).length;s=r.save;
 }
 assert.ok(gold>10&&count[0]>count[1]&&count[1]>count[2]&&count[2]>count[3],String(count));
 assert.ok(s.done.length>20,'sets can be finished');assert.equal(s.opened,400);
 assert.deepEqual(parsePkSave(JSON.stringify(s)),s);
 assert.ok(bestCards(s.cards,3).every(c=>c.finish===3));
}
{// A finished set pays two packs once
 const set=cat.sets[0],cards=Object.fromEntries(set.slugs.slice(1).map(x=>[x,{finish:0,count:1}])),r=ripPack({...first,packs:1,cards,chase:set.id},cat,seededRng('set'));
 assert.ok(r.sets.includes(set.id));const again=ripPack(r.save,cat,seededRng('set2'));assert.ok(!again.sets.includes(set.id));
 assert.equal(chasedSet(r.save,cat).id,cat.sets[1].id,'a full set hands the chase to the next one');
}

{// Newest first holds for posters named with digits only ("300"), which objects always list first
 const cards={jaws:{finish:2,count:1},'300':{finish:2,count:1,pack:7},up:{finish:2,count:1,pack:3},'21':{finish:0,count:1,pack:8}},saved=parsePkSave(JSON.stringify({cards})).cards;
 assert.deepEqual(newestCards(saved).map(([slug])=>slug),['21','300','up','jaws']);
 assert.deepEqual(bestCards(saved,3).map(c=>c.slug),['300','up','jaws']);
 const r=ripPack({...first,packs:1,opened:4},cat,seededRng('when'));assert.ok(Object.values(r.save.cards).every(c=>c.pack===5));
 const again=ripPack({...r.save,packs:1,cards:Object.fromEntries(cat.slugs.map(x=>[x,{finish:0,count:1,pack:2}]))},cat,seededRng('later'));
 assert.ok(Object.values(again.save.cards).every(c=>c.pack===2),'a double or upgrade keeps its place in the binder');
}

/* Broken saves load as empty or cleaned */
for(const raw of [null,'','nope','[]','4','{"packs":-3}'])assert.deepEqual(parsePkSave(raw),emptyPkSave(),String(raw));
assert.deepEqual(parsePkSave('{"cards":{"../x":{"finish":1},"jaws":{"finish":9,"count":0},"up":null},"stubs":99}').cards,{jaws:{finish:3,count:1}});
assert.equal(pkFinishes.length,4);
assert.match(pkShareText([{slug:'jaws',finish:0},{slug:'up',finish:3}],s=>s.toUpperCase()),/Gold UP .*⬛🟨/);
console.log('Poster Packs rules passed: catalog, sets, odds, XP and daily packs, rips, stubs and saves');
