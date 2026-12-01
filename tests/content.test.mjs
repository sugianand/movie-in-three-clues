import assert from 'node:assert/strict';
import {movies as catalog,activeMovieIds,newRoom,player,chooseDeck,act,view,advance} from '../lib/game.ts';
const movies=activeMovieIds.map(i=>catalog[i]).filter(m=>m.region!=='tv'); // TV shows have their own tests/tv-shows.test.mjs
// 100 + 100 original picks, plus the hand-written blockbuster pack (35 Indian appended, 11 Hollywood appended + 11 upgraded).
for(const [region,classic,modern] of [['indian',62,73],['hollywood',59,63]]){
 assert.equal(movies.filter(m=>m.region===region&&m.year<2010).length,classic);
 assert.equal(movies.filter(m=>m.region===region&&m.year>=2010).length,modern);
}
const total=257;
const canonical=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'').replace(/^the/,'');
assert.equal(new Set(movies.map(m=>canonical(m.title))).size,total);
assert(movies.every(m=>m.clues.every(c=>!c.includes('undefined')&&!c.includes('null'))));
assert(movies.filter(m=>m.region==='hollywood').every(m=>m.language==='English'));
assert.equal(movies.length,total);assert.equal(new Set(movies.map(m=>m.title)).size,total);assert(movies.every(m=>m.clues.length===3&&m.clues.every(c=>c.length>20)));
let room=newRoom('ABC234',player('Host'));const seen=[];let last=[];
const games=Math.floor(total/5),leftover=total-games*5;
for(let game=0;game<games;game++){chooseDeck(room);assert.equal(new Set(room.deck).size,5);seen.push(...room.deck);last=[...room.deck];room=JSON.parse(JSON.stringify(room));}
assert.equal(new Set(seen).size,games*5);assert.equal(room.seen.length,games*5);
const unseen=activeMovieIds.filter(i=>catalog[i].region!=='tv'&&!seen.includes(i));assert.equal(unseen.length,leftover);
chooseDeck(room);assert.equal(room.cycle,2);assert.equal(new Set(room.deck).size,5);assert(unseen.every(i=>room.deck.includes(i)),'the last unseen titles are dealt before the reshuffle');assert(room.deck.every(i=>!last.includes(i)));assert.equal(room.seen.length,5-leftover);
const legacy={...room};delete legacy.seen;const old=[...legacy.deck];chooseDeck(legacy);assert(legacy.deck.every(i=>!old.includes(i)));
const a=player('A'),b=player('B'),c=player('C'),d=player('D');const r=newRoom('DEF234',a,0);r.players.push(b,c,d);act(r,a.token,{action:'start'},0);
const title=catalog[r.deck[0]].title;
act(r,a.token,{action:'guess',round:0,stage:0,guess:title},1);
act(r,b.token,{action:'guess',round:0,stage:1,guess:title},15001);
act(r,c.token,{action:'guess',round:0,stage:2,guess:title},30001);
advance(r,45000);assert.deepEqual(r.stats[title],{title,plays:1,players:4,first:1,second:1,third:1,missed:1});
for(let i=0;i<5;i++)view(r,a.token,45001);assert.equal(r.stats[title].plays,1);
assert.deepEqual(view(r,a.token,45001).report,[]);
r.status='finished';assert.equal(view(r,a.token,45001).report.length,1);assert.deepEqual(view(r,b.token,45001).report,[]);
console.log(`PASS: ${total} active movies, ${games} no-repeat games, reshuffle boundary, saved/legacy room history, clue/miss counts recorded once, host-only report.`);
// Collection descriptions state the real pool sizes.
const {collections}=await import('../lib/game-settings.ts');const {eligibleMovies}=await import('../lib/game.ts');
const size=c=>eligibleMovies({collection:c,era:'all'}).length;
assert.equal(collections.find(c=>c.value==='mixed').description,`${size('indian')} Indian + ${size('hollywood')} American`);
assert(collections.find(c=>c.value==='indian').description.startsWith(`${size('indian')} `));
assert(collections.find(c=>c.value==='hollywood').description.startsWith(`${size('hollywood')} `));
assert(collections.find(c=>c.value==='shows').description.startsWith(`${size('shows')} `));
