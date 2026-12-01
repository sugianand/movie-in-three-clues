import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies,newRoom,player,act,advance,eligibleMovies,matches} from '../lib/game.ts';
import {parseSettings,collections,settingsLabel} from '../lib/game-settings.ts';
import {dailyMovie} from '../lib/daily.ts';
import {dailyBankEnd} from '../lib/movie-bank.ts';
import {findTitles} from '../lib/title-search.ts';
const shows=movies.filter(m=>m.region==='tv'),all=era=>c=>eligibleMovies({collection:c,era}).length;
assert.equal(shows.length,107);
assert(shows.every(m=>m.clues.length===3&&m.clues.every(c=>typeof c==='string'&&c.length>10)),'every show has 3 clues');
// Appended after the films so saved decks keep their indices; the blockbuster pack is appended after them (dailyBankEnd).
const firstTv=movies.findIndex(m=>m.region==='tv');
assert.equal(dailyBankEnd-firstTv,107);assert(movies.slice(firstTv,dailyBankEnd).every(m=>m.region==='tv'));assert(movies.slice(dailyBankEnd).every(m=>m.region!=='tv'));
assert.equal(eligibleMovies({collection:'shows',era:'all'}).length,107);
assert(eligibleMovies({collection:'shows',era:'all'}).every(i=>movies[i].region==='tv'));
assert.equal(all('all')('mixed'),257);assert.equal(all('all')('indian'),135);assert.equal(all('all')('hollywood'),122);
for(const c of ['mixed','indian','hollywood'])assert(eligibleMovies({collection:c,era:'all'}).every(i=>movies[i].region!=='tv'));
const classic=eligibleMovies({collection:'shows',era:'classic'}),modern=eligibleMovies({collection:'shows',era:'modern'});
assert.equal(classic.length+modern.length,107);assert(classic.every(i=>movies[i].year<2010));assert(modern.every(i=>movies[i].year>=2010));
assert(collections.some(c=>c.value==='shows'&&c.label==='TV shows'));
assert.equal(parseSettings({collection:'shows',era:'all'}).collection,'shows');
assert.match(settingsLabel(parseSettings({collection:'shows',era:'all'})),/TV shows/);
// Play a match with a show title, then with an alias.
const host=player('Host'),guest=player('Guest'),r=newRoom('ABC234',host,0);r.players.push(guest);
act(r,host.token,{action:'settings',settings:{collection:'shows',era:'all',rounds:3}},0);
act(r,host.token,{action:'start'},0);
assert(r.deck.every(i=>movies[i].region==='tv'));
const withAlias=shows.find(m=>m.aliases.length);assert(withAlias,'at least one show has an alias');
let t=0;
for(let round=0;round<3;round++){
 const m=movies[r.deck[r.round]];
 const guess=round===1?(m.aliases[0]??m.title):m.title;
 act(r,guest.token,{action:'guess',round:r.round,stage:0,guess:'definitely wrong zzz'},t+1000);
 act(r,host.token,{action:'guess',round:r.round,stage:0,guess},t+2000);
 assert(r.players[0].solved,'correct show guess solves the round');
 assert(!r.players[1].solved);
 t+=3000;
 advance(r,t+50000);assert.equal(r.status,'reveal');
 act(r,host.token,{action:'next',round:r.round},t+51000);t+=51000;
}
assert(matches(withAlias.title,withAlias)&&matches(withAlias.aliases[0],withAlias));
assert(!matches('Not A Real Show Title',withAlias));
// Daily Premiere never selects a TV show, and its mapping ignores them.
const filmBank=movies.slice(0,dailyBankEnd).filter(m=>m.region!=='tv');
for(let d=0;d<800;d++){
 const date=new Date(Date.UTC(2026,0,1)+d*86400000).toISOString().slice(0,10),pick=dailyMovie(date);
 assert.notEqual(pick.region,'tv');
 const sorted=[...filmBank].sort((a,b)=>a.title<b.title?-1:a.title>b.title?1:0),day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000);
 assert.equal(pick,sorted[((day*73)%sorted.length+sorted.length)%sorted.length]);
}
// Autocomplete catalog includes shows and their aliases.
const catalog=JSON.parse(readFileSync(new URL('../data/movie-titles.json',import.meta.url),'utf8'));
assert(findTitles(catalog,'stranger things').some(e=>e.title==='Stranger Things'));
assert(findTitles(catalog,withAlias.aliases[0]).some(e=>e.title===withAlias.title));
console.log('PASS: TV shows collection, unchanged film pools, play, aliases, daily exclusion and autocomplete.');
