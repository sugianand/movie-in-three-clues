import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {buildSpotlightPool,pickSpotlight,canIdle,idleDelay,idleWaitLeft,idleAfterMs,realMove,cluePoints} from '../lib/idle-mode.ts';
import {movies} from '../lib/movie-bank.ts';
import {posterWall} from '../lib/poster-wall.ts';
import {normalizePosterTitle} from '../lib/poster-peek.ts';

// Timer rules.
assert.equal(idleAfterMs,60_000);
assert.equal(idleDelay(null),60_000);
assert.equal(idleDelay('1500'),1500);
for(const bad of ['','abc','10','-5','999999'])assert.equal(idleDelay(bad),60_000,bad);
assert.equal(idleWaitLeft(1000,1000,60_000),60_000);
assert.equal(idleWaitLeft(61_000,1000,60_000),0);
assert.equal(idleWaitLeft(90_000,1000,60_000),0);
const home={home:true,overlay:false,typing:false,hidden:false,playing:false};
assert.equal(canIdle(home),true);
for(const [key,value] of [['home',false],['overlay',true],['typing',true],['hidden',true],['playing',true]])assert.equal(canIdle({...home,[key]:value}),false,key);
assert.equal(realMove(null,{x:5,y:5}),false);
assert.equal(realMove({x:5,y:5},{x:6,y:6}),false);
assert.equal(realMove({x:5,y:5},{x:15,y:5}),true);
assert.deepEqual([...cluePoints],[300,200,100]);

// The spotlight always pairs a poster and clues for the same film.
const sources=JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url),'utf8'));
const pool=buildSpotlightPool(movies,sources,posterWall);
assert.ok(pool.length>500,`pool is only ${pool.length}`);
const slugs=new Set(),ids=new Set();
for(const s of pool){
 const film=movies[s.id];
 assert.equal(film.title,s.title);
 assert.equal(film.year,s.year);
 assert.notEqual(film.region,'tv');
 assert.equal(film.clues.length,3);
 assert.equal(sources[s.slug].kind,'movie');
 assert.equal(normalizePosterTitle(sources[s.slug].title),normalizePosterTitle(film.title),s.slug);
 assert.ok(existsSync(new URL(`../public/posters/${s.slug}.webp`,import.meta.url)),s.slug);
 assert.ok(posterWall.includes(s.slug),s.slug);
 assert.ok(!slugs.has(s.slug)&&!ids.has(s.id),`used twice: ${s.slug}`);
 slugs.add(s.slug);ids.add(s.id);
}
// Remakes and shared titles stay out.
const film=(title,year,region='hollywood')=>({title,year,region,language:'English',aliases:[],clues:['a','b','c']});
const fake={dup:{title:'Twin',kind:'movie'},solo:{title:'Solo',kind:'movie'},show:{title:'Show',kind:'tv'},'old-1950':{title:'Old',kind:'movie'}};
assert.deepEqual(buildSpotlightPool([film('Twin',1980),film('Twin',2010),film('Solo',2000),film('Show',2001),film('Old',1999),film('No Poster',2002)],fake,Object.keys(fake)).map(s=>s.slug),['solo']);

// The picker avoids titles already printed on screen and recent repeats.
const three=pool.slice(0,3);
assert.equal(pickSpotlight(three,{recent:[three[0].id],onScreen:[three[1].slug]},()=>0).id,three[2].id);
assert.equal(pickSpotlight(three,{recent:three.map(s=>s.id),onScreen:[three[0].slug]},()=>0).id,three[1].id);
assert.equal(pickSpotlight([],{}),null);
console.log(`idle mode tests passed (${pool.length} spotlight films)`);
