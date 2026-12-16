import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cleanCap,clueLeaks} from '../lib/cap.ts';
import {movies} from '../lib/game.ts';
import {bloopers,bookJc,buildCuts,clapAt,clapHit,clapZone,drops,fixOrder,focusGive,focusSpot,isBoss,jcBand,jcBest,jcBosses,jcCalmCuts,jcCardData,jcClueMax,jcDareUrl,jcGames,jcKinds,jcLives,jcMax,jcMs,jcNotice,jcReel,jcScore,jcShareText,jcSpeed,jcStreak,jcUrl,litSeats,markCut,parseJcDare,parseJcSave,startJc} from '../lib/jump-cut.ts';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {poolIndices} from '../lib/practice.ts';
import {practicePools} from '../lib/pools.ts';
import {xpForEvent} from '../lib/progression.ts';
import {sameFranchise} from '../lib/redstring.ts';

const sources=JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)));
const map=posterMap(buildPosterIndex(sources),movies,movies.keys()),idsFor=pool=>poolIndices(pool,'all',i=>map.has(i));
assert.equal(jcKinds.length,15);

// Every pool deals fair, pictured, repeatable cuts.
for(const {value:pool} of practicePools)for(let s=0;s<14;s++)for(const calm of [false,true]){
 const deal={pool,seed:`s${s}`,calm},cuts=buildCuts(idsFor(pool),movies,deal);
 assert.equal(cuts.length,calm?jcCalmCuts:jcMax);
 if(s<2)assert.deepEqual(buildCuts(idsFor(pool),movies,deal),cuts);
 let before='';
 cuts.forEach((c,i)=>{
  assert.equal(c.nth,i);assert.equal(c.kind==='boss',isBoss(i),'a boss closes every reel and turns up nowhere else');
  if(c.kind!=='boss'){assert.notEqual(c.kind,before,'never the same game twice running');before=c.kind;}
  assert.ok(c.ms>=jcGames[c.kind].least&&c.ms<=jcGames[c.kind].ms);assert.ok(c.ids.every(id=>map.has(id)));assert.equal(new Set(c.ids).size,c.ids.length);assert.equal(c.dice.length,16);assert.ok(c.why);
  if(calm)assert.ok(!jcGames[c.kind].beat&&c.speed===1,'no timing games without a clock');
  const right=movies[c.ids[c.answer]];
  if(['older','find','flip','boss'].includes(c.kind)){
   const want={older:2,find:c.hard>1?6:4,flip:4+c.hard*2,boss:4}[c.kind];assert.equal(c.ids.length,want,`${pool} ${c.kind}`);
   c.ids.forEach((a,k)=>c.ids.slice(k+1).forEach(b=>assert.ok(!sameFranchise(movies[a].title,movies[b].title),`${movies[a].title} / ${movies[b].title}`)));
  }
  if(c.kind==='older'){const other=movies[c.ids[1-c.answer]];assert.ok(other.year-right.year>=3,`${right.title} and ${other.title}`);}
  if(c.kind==='name'){assert.equal(c.options.length,3);assert.equal(new Set(c.options).size,3);assert.equal(c.options[c.answer],movies[c.ids[0]].title);}
  if(c.kind==='fill'){
   const [x,y,z,sign]=c.options,title=movies[c.ids[0]].title.toUpperCase();assert.equal(new Set([x,y,z]).size,3);assert.equal(sign.replace('_',c.options[c.answer]),title);assert.match(sign,/^[A-Z_ ]+$/);
   [x,y,z].forEach((l,k)=>{if(k!==c.answer)assert.ok(!movies.some(m=>map.has(m)&&m.title.toUpperCase()===sign.replace('_',l)));});
  }
  if(c.kind==='boss'){assert.equal(c.clues.length,3);for(const clue of c.clues){assert.ok(clue.length<=jcClueMax&&!clueLeaks(right,clue)&&!/Title hint/.test(clue));c.ids.forEach((id,k)=>{if(k!==c.answer)assert.ok(cleanCap(movies[id],right,clue),'a clue never fits a wrong poster');});}}
  if(c.kind==='clap'){
   const [a,b]=clapZone(c);assert.ok(a>=.34&&b<=.95&&b-a>.15);
   let first=0;while(!clapHit(c,first)&&first<c.ms)first+=10;assert.ok(first>250&&first<c.ms*.8,'the green comes round with time to spare');assert.ok(!clapHit(c,0));
  }
  if(c.kind==='focus'){const f=focusSpot(c);assert.ok(Math.abs(f.at-f.from)>focusGive(c.hard)*2);}
  if(c.kind==='hush'){const l=litSeats(c);assert.equal(l.length,3+c.hard);assert.equal(new Set(l.map(x=>x.seat)).size,l.length);assert.ok(l.every(x=>x.at<.5));}
  if(c.kind==='fix'){const o=fixOrder(c);assert.equal(o.filter((p,k)=>p!==k).length,2);assert.deepEqual([...o].sort(),[0,1,2,3,4,5]);}
  if(c.kind==='dodge'||c.kind==='catch'){const d=drops(c);d.forEach((x,k)=>{assert.ok(x.lane>=0&&x.lane<=2&&x.from>=-.03&&x.land<.96);if(k&&c.kind==='catch')assert.ok(Math.abs(x.lane-d[k-1].lane)<=1);if(k)assert.ok((x.land-d[k-1].land)*c.ms>=280,'time to change lane');});}
 });
 if(!calm)for(const k of jcKinds)assert.ok(cuts.slice(0,18).some(c=>c.kind===k),'every game turns up within two reels');
}
// A rehearsal is one game, and not the same deal as the real thing.
assert.ok(buildCuts(idsFor('mixed'),movies,{pool:'mixed',seed:'x',calm:false,only:'flip'},8).every(c=>c.kind==='flip'));

// It only ever gets faster, down to a floor.
for(let i=1;i<jcMax;i++)assert.ok(jcSpeed(i)>=jcSpeed(i-1));
assert.equal(jcSpeed(0),1);assert.equal(jcSpeed(jcMax),2.2);assert.equal(jcMs('pop',99),jcGames.pop.least);
assert.equal(jcNotice(0,false),'');assert.equal(jcNotice(4,false),'faster');assert.equal(jcNotice(4,true),'');assert.equal(jcNotice(8,false),'boss');assert.equal(jcNotice(8,true),'boss');assert.equal(jcNotice(9,false),'faster');
assert.equal(clapAt({speed:1,hard:0},1500),1);assert.equal(clapAt({speed:1,hard:0},3000),0);

// Lives: three misses end it, a beaten boss gives one back, and never more than three.
const deal={pool:'mixed',seed:'lives',calm:false},cuts=buildCuts(idsFor('mixed'),movies,deal);
let r=startJc(deal,cuts);r=markCut(r,false);assert.equal(r.lives,2);for(let i=0;i<7;i++)r=markCut(r,true);assert.equal(r.lives,2);r=markCut(r,true);assert.equal(r.lives,3);assert.equal(jcBosses(r),1);
r=markCut(markCut(markCut(r,false),false),false);assert.ok(r.over&&r.lives===0);assert.equal(markCut(r,true),r);assert.equal(jcScore(r),8);assert.equal(jcStreak(r),8);assert.equal(bloopers(r).length,4);
let all=startJc(deal,cuts);while(!all.over)all=markCut(all,true);assert.equal(jcScore(all),jcMax);assert.equal(all.lives,jcLives);
assert.ok(jcBand(0)&&jcBand(9)!==jcBand(50));

// Saves: bests by pool and clock, what has been found, and nothing from a broken save.
const one=bookJc(parseJcSave(null),r);assert.ok(one.isBest);assert.equal(jcBest(one.save,'mixed',false),8);assert.equal(jcBest(one.save,'mixed',true),0);assert.ok(one.save.met.includes('boss')&&one.save.met.length>5);
assert.ok(!bookJc(one.save,r).isBest);assert.deepEqual(parseJcSave(JSON.stringify(one.save)),one.save);
assert.ok(!bookJc(parseJcSave(null),{...r,deal:{...deal,only:'pop'}}).isBest);
for(const raw of ['','{','[]','null','{"bests":{"mixed":"9","nope":3},"met":"clap","pool":"x","calm":1}'])assert.deepEqual(parseJcSave(raw),{pool:'mixed',calm:null,bests:{},met:[]});

// Links survive the trip, and broken ones are refused.
for(const calm of [false,true]){const link=jcDareUrl({...r,deal:{...deal,calm}});assert.ok(link.startsWith(jcUrl));assert.deepEqual(parseJcDare(new URL(link).searchParams.get('jump')),{pool:'mixed',seed:'lives',target:8,calm});}
for(const raw of [null,'','1','mixed','mixed.ab','cats.ab.3','mixed.a b.3','mixed.ab.3.loud'])assert.equal(parseJcDare(raw),null);
assert.equal(parseJcDare('tv.ab.999').target,jcMax);

// Nothing shared names a title.
const text=jcShareText(r),card=jcCardData(r,true);
assert.match(text,/8 clean cuts/);assert.equal(card.cells.length,12);assert.equal(card.badge,'NEW BEST');
for(const c of r.cuts.slice(0,12))for(const id of c.ids)assert.ok(movies[id].title.length<4||!text.includes(movies[id].title));
assert.ok(jcShareText(all).length<400);assert.equal(jcReel,9);

assert.ok(xpForEvent({kind:'jump',id:'jump:1',at:1,hits:20,bosses:2})>xpForEvent({kind:'jump',id:'jump:1',at:1,hits:5,bosses:0}));assert.ok(xpForEvent({kind:'jump',id:'jump:1',at:1,hits:1e9,bosses:1e9})<260);
console.log('Jump Cut tests passed');
