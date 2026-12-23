import assert from 'node:assert/strict';
import {lintClues,namesTitle,leakedWord,INFO_TYPES} from '../scripts/lint-clues.mjs';
import {titleHint} from '../lib/expanded-movies.ts';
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

assert(types(film('Kung Fu Panda',[good[0],good[1],'A panda called Po learns kung fu.'])).includes('leak-title'));

// The whole bank is clean. Titles with no plot line yet are only notes (see docs/clue-review.md).
const {movies}=await import('../lib/game.ts');
const problems=lintClues(movies).filter(i=>!INFO_TYPES.has(i.type));
assert.deepEqual(problems.map(i=>`${i.type}: ${i.title} (${i.year}) clue ${i.clue}: ${i.detail}`),[]);

// Generated masks never hand over a number or initials title, and keep accented letters hidden.
assert.equal(titleHint('300'),'3__');
assert.equal(titleHint('50/50'),'5_/__');
assert.equal(titleHint('R.I.P.D.'),'R._._._.');
assert.equal(titleHint('Am\u00e9lie'),'Am____');
assert.equal(titleHint('Iron Man 3'),'I___ M__ 3');
// Generated clues never name the film through its character or a namesake actor.
const card=title=>movies.find(m=>m.title===title);
assert(!card('Deadpool').clues[2].split('Title hint')[0].includes('Deadpool'));
assert(card('Deadpool').clues[2].startsWith('Ryan Reynolds plays Wade Wilson.'));
assert(!card('Annabelle').clues[2].includes('Annabelle Wallis'));
assert(!card('Django Unchained').clues[2].includes('plays Django'));

console.log(`PASS: clue linter detectors and ${movies.length} clean titles.`);
