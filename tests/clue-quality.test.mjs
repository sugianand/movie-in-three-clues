import assert from 'node:assert/strict';
import {lintClues,namesTitle,leakedWord} from '../scripts/lint-clues.mjs';
const film=(title,clues,extra={})=>({title,year:2000,language:'English',region:'hollywood',aliases:[],clues,...extra});
const good=['A lighthouse keeper finds a message nobody was meant to read.','The keeper crosses an ocean to return it to its author.','Two strangers finally meet on a pier in winter.'];
const types=m=>[...new Set(lintClues([m]).map(i=>i.type))];

// Each detector fires on a bad card and stays quiet on a good one.
assert.deepEqual(types(film('Harbor Signal',good)),[]);
assert(types(film('Harbor Signal',[good[0],'A signal tower changes two lives for good.',good[2]])).includes('leak-title'));
assert(types(film('Harbor Signal',[good[0],good[1],'Everyone remembers Harbor Signal for its last scene.'])).includes('leak-title'));
assert(types(film('Harbor Signal',[good[0],good[1],'The cast includes A and B. Title hint: Harbor Signal'])).includes('mask-reveals'));
assert(types(film('Amélie',[good[0],good[1],'The cast includes A and B. Title hint: A_é_ie'])).includes('mask-malformed'));
assert(types(film('Harbor Signal',['Too short.',good[1],good[2]])).includes('too-short'));
assert(types(film('Harbor Signal',['Released in 1999, directed by A, and featuring B.',good[1],good[2]])).includes('year-mismatch'));
assert(types(film('Harbor Signal',[good[0],good[1]+'.',good[2]])).includes('format'));
assert(types(film('Harbor Signal',['This film follows a lighthouse keeper through one winter.',good[1],good[2]],{region:'tv'})).includes('tv-as-movie'));
assert(lintClues([film('Harbor Signal',good),film('Winter Pier',good)]).some(i=>i.type==='duplicate'));
// Everyday one-word titles only count with their own capitals; aliases always count.
assert.equal(namesTitle(film('Up',good),'The house floats up into the sky.'),null);
assert.equal(namesTitle(film('Up',good),'It is the film Up in all but name.'),'Up');
assert.equal(namesTitle(film('PK',good),'Everyone calls the visitor PK.'),'PK');
assert.equal(namesTitle(film('Enthiran',good,{aliases:['Robot']}),'A robot learns to love.'),'Robot');
assert.equal(leakedWord(film('The Night of the Hunter',good),'A man waits all night.'),null);

console.log('PASS: clue linter detectors.');
