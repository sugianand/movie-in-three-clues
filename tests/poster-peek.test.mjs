import assert from 'node:assert/strict';
import fs from 'node:fs';
import {movies,activeMovieIds} from '../lib/game.ts';
import {normalizePosterTitle,buildPosterIndex,posterSlugFor,posterMap,peekLevelFor,peekLevels,peekBonus,peekMinTitles} from '../lib/poster-peek.ts';

const sources=JSON.parse(fs.readFileSync(new URL('../public/posters/sources.json',import.meta.url),'utf8'));
const index=buildPosterIndex(sources);
const find=(t,year,region='hollywood')=>posterSlugFor(index,{title:t,year,region});

// Normalization
assert.equal(normalizePosterTitle('The Dark Knight'),normalizePosterTitle('dark knight'));
assert.equal(normalizePosterTitle('Léon: The Professional'),normalizePosterTitle('Leon The Professional'));
assert.equal(normalizePosterTitle('Mr. & Mrs. Smith'),normalizePosterTitle('Mr and Mrs Smith'));
assert.equal(normalizePosterTitle('The'),'the');

// Plain matches, punctuation differences
assert.equal(find('Titanic',1997),'titanic');
assert.equal(find('The Dark Knight',2008),'the-dark-knight');
assert.equal(find('Harry Potter and the Sorcerer’s Stone',2001),'harry-potter-and-the-sorcerers-stone');
assert.equal(find('Nonexistent Movie 9',2020),undefined);

// Duplicates: tv vs movie, The Batman vs Batman, year suffix
assert.equal(find('The Boys',2019,'tv'),'tv-the-boys');
assert.equal(find('Boys',2003,'indian'),'boys');
assert.equal(find('The Batman',2022),'the-batman');
assert.equal(find('Batman',1989),'batman');
assert.match(find('The Godfather Part II',1974),/^the-godfather-part-ii(-1974)?$/);
// Same title twice: the year in the slug decides
const dup=buildPosterIndex({'dune':{title:'Dune',kind:'movie'},'dune-1984':{title:'Dune',kind:'movie'}});
assert.equal(posterSlugFor(dup,{title:'Dune',year:1984,region:'hollywood'}),'dune-1984');
assert.equal(posterSlugFor(dup,{title:'Dune',year:2021,region:'hollywood'}),'dune');
assert.equal(find('Stranger Things',2016,'tv'),'tv-stranger-things');
// A lone poster of the wrong kind is not used
assert.equal(posterSlugFor(buildPosterIndex({'tv-x':{title:'Zed',kind:'tv'}}),{title:'Zed',year:2000,region:'hollywood'}),undefined);

// Index tolerates junk
assert.equal(buildPosterIndex({a:{}, b:null}).byTitle.size,0);

// Every mapped slug has a poster file, and TV entries map to tv- slugs
const map=posterMap(index,movies,activeMovieIds);
assert.ok(map.size>250,`coverage ${map.size}`);
for(const [i,slug] of map){
 assert.ok(fs.existsSync(new URL(`../public/posters/${slug}.webp`,import.meta.url)),`${slug} file`);
 assert.equal(slug.startsWith('tv-'),movies[i].region==='tv',`${movies[i].title} kind`);
}
assert.ok(map.size>=peekMinTitles);

// Obscuring ramps down, reveal clears everything
const [a,b,c]=peekLevels;
assert.ok(a.blurPx>=24&&a.blurPx>b.blurPx&&b.blurPx>c.blurPx&&c.blurPx>0);
assert.ok(a.pixelCols<b.pixelCols&&b.pixelCols<c.pixelCols);
assert.ok(a.showMark&&!b.showMark);
assert.equal(peekLevelFor(0,false),a);assert.equal(peekLevelFor(5,false),c);assert.equal(peekLevelFor(-1,false),a);
const r=peekLevelFor(2,true);assert.equal(r.blurPx,0);assert.equal(r.pixelOpacity,0);assert.equal(r.stage,'reveal');

// Bonus
assert.equal(peekBonus(1),50);assert.ok(peekBonus(1)>peekBonus(2)&&peekBonus(2)>peekBonus(3)&&peekBonus(3)>0);
assert.equal(peekBonus(0),0);assert.equal(peekBonus(4),0);assert.equal(peekBonus(1.5),0);
console.log('poster-peek tests passed');
