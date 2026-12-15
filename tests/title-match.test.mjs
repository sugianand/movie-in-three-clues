import assert from 'node:assert/strict';
import {movies,matches,activeMovieIds,newRoom,player,act} from '../lib/game.ts';
import {findTitles} from '../lib/title-search.ts';

const film=title=>{const found=movies.find(m=>m.title===title);assert(found,`${title} is in the catalog`);return found;};
const accepts=(guess,title)=>assert(matches(guess,film(title)),`"${guess}" should be accepted for ${title}`);
const rejects=(guess,title)=>assert(!matches(guess,film(title)),`"${guess}" should be rejected for ${title}`);

// The same title written another way never costs a clue.
accepts('Rick & Morty','Rick and Morty');
accepts('Beauty & the Beast','Beauty and the Beast');
accepts('Iron Man III','Iron Man 3');
accepts('toy story three','Toy Story 3');
accepts('Terminator II: Judgment Day','Terminator 2: Judgment Day');
accepts('Brahmastra Part 1: Shiva','Brahmastra Part One: Shiva');
accepts('thedarkknight','The Dark Knight');
accepts('Titanic (1997)','Titanic');
rejects('Titanic (1953)','Titanic');

// Typos still work, including inside number words.
accepts('Jurasic Park','Jurassic Park');
accepts('Brooklyn Nin-Nine','Brooklyn Nine-Nine');
accepts('onepiece','One Piece');

// A different number is a different film, however it is written.
rejects('Iron Man 2','Iron Man 3');
rejects('Iron Man II','Iron Man 3');
rejects('Iron Man','Iron Man 3');
rejects('K.G.F: Chapter Two','K.G.F: Chapter 1');
for(const suffix of ['II','IV','V','2','two','Part II'])rejects(`Back to the Future ${suffix}`,'Back to the Future');
for(const i of activeMovieIds){
 const movie=movies[i];
 assert(matches(movie.title,movie),`${movie.title} matches itself`);
 for(const guess of ['','   ','the','&','!!!'])assert(!matches(guess,movie),`"${guess}" is not ${movie.title}`);
}

// The same wrong title in another spelling is a repeat, so it does not use up the next clue.
const host=player('Host'),guest=player('Guest'),room=newRoom('ABC234',host,1000);room.players.push(guest);
act(room,host.token,{action:'start'},1000);room.deck[0]=movies.indexOf(film('Titanic'));
const roundStart=room.started;
act(room,host.token,{action:'guess',round:0,stage:0,guess:'Iron Man 3'},roundStart+1);
assert.throws(()=>act(room,host.token,{action:'guess',round:0,stage:1,guess:'iron man III'},roundStart+15_001),/already tried/);
act(room,host.token,{action:'guess',round:0,stage:1,guess:'Titanic'},roundStart+15_002);assert.equal(host.score,200);

// Suggestions find a title whichever way "and" is typed.
const catalog=[{title:'Beauty and the Beast',year:1991,aliases:[]},{title:'Lilo & Stitch',year:2002,aliases:[]}];
assert.deepEqual(findTitles(catalog,'beauty & the').map(x=>x.title),['Beauty and the Beast']);
assert.deepEqual(findTitles(catalog,'lilo and').map(x=>x.title),['Lilo & Stitch']);
console.log('PASS: ampersands, numerals, number words, years, typos and sequels in typed titles.');
