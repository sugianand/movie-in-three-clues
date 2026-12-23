import assert from 'node:assert/strict';
import {titleDifficulty} from '../lib/title-difficulty.ts';
import {movies,activeMovieIds} from '../lib/game.ts';

const find=title=>movies.find(m=>m.title===title);
// Popularity, age and a revealing first clue all move the score the way a player would expect.
const card=(extra={})=>({title:'Harbor Signal',year:2005,region:'hollywood',clues:['A lighthouse keeper finds a message nobody was meant to read.','x','y'],...extra});
assert(titleDifficulty(card({year:1970})).score>titleDifficulty(card()).score);
assert(titleDifficulty(card()).score>titleDifficulty(card({year:2020})).score);
assert(titleDifficulty(card({clues:['This 2005 drama film includes A and B in its cast.','x','y']})).score>titleDifficulty(card()).score);
assert(titleDifficulty(card({clues:['A keeper sails to meet Marguerite before winter.','x','y']})).score<titleDifficulty(card()).score);
assert(titleDifficulty(find('Avengers: Endgame')).score<titleDifficulty(card()).score);
assert.equal(titleDifficulty(find('Avengers: Endgame')).level,'easy');

// Every title scores in range, repeatably, and each match pool has a real spread.
for(const m of movies){const d=titleDifficulty(m);assert(d.score>=0&&d.score<=100&&d.reasons.length,m.title);assert.deepEqual(titleDifficulty(m),d);}
const counts={};
for(const i of activeMovieIds){const m=movies[i];(counts[m.region]??={easy:0,medium:0,hard:0})[titleDifficulty(m).level]++;}
for(const [region,c] of Object.entries(counts))assert(Object.values(c).filter(Boolean).length>=2,`${region} ${JSON.stringify(c)}`);
console.log(`PASS: title difficulty for ${movies.length} titles; match pools ${JSON.stringify(counts)}.`);
