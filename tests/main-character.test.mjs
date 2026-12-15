import assert from 'node:assert/strict';
import {movies,activeMovieIds} from '../lib/game.ts';
import {poolIndices} from '../lib/practice.ts';
import {xpForEvent} from '../lib/progression.ts';
import {buildMcDeck,mcCall,mcCard,mcCardData,mcDefaults,mcFastest,mcFlip,mcGot,mcHelp,mcMemory,mcNextTurn,mcOffLimits,mcOver,mcRemember,mcShareText,mcSpin,mcStandings,mcStyleAt,mcStyles,mcTilt,mcTurn,mcUp,mcWinners,parseMcSave,startMc} from '../lib/main-character.ts';

const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').match(/[a-z0-9]+/g)??[];
const pool=poolIndices('mixed','all');

// What friends see: a plot line and names to avoid, never the title leaking into the list, never the masked title hint.
for(const i of activeMovieIds){
 const m=movies[i],help=mcHelp(m),off=mcOffLimits(m),title=new Set(norm(m.title));
 assert.ok(help.length>10&&help.length<=140,`${m.title}: help line fits the card`);
 assert.doesNotMatch(help,/Title hint|__/);
 assert.ok(off.length<=3&&new Set(off).size===off.length);
 for(const name of off){
  assert.ok(m.clues.some(c=>c.includes(name)),`${m.title}: "${name}" comes from its own clues`);
  assert.ok(!norm(name).some(w=>title.has(w)),`${m.title}: "${name}" repeats the title`);
  assert.ok(!norm(name).some(w=>norm(help).includes(w)),`${m.title}: "${name}" is banned but printed in the help line`);
 }
}
assert.deepEqual(mcOffLimits(movies.find(m=>m.title==='Titanic')),['Jack','Rose']);
assert.ok(activeMovieIds.filter(i=>!mcOffLimits(movies[i]).length).length<15,'nearly every title has a name to avoid');

// Deck: seeded, no repeats, and recently played titles go to the back.
const deck=buildMcDeck(pool,movies,'abcd');
assert.deepEqual(deck,buildMcDeck(pool,movies,'abcd'));
assert.notDeepEqual(deck,buildMcDeck(pool,movies,'abce'));
assert.equal(new Set(deck.map(i=>movies[i].title)).size,deck.length);
const recent=deck.slice(0,30),later=buildMcDeck(pool,movies,'abcd',recent);
assert.equal(later.length,deck.length);
assert.ok(!later.slice(0,-30).some(i=>recent.includes(i)));

// Chaos: every rule once a lap, and never the same one twice in a row, across many laps.
for(const seed of ['a1b2','zz99','q7q7','m3m3']){
 const run=Array.from({length:mcStyles.length*8},(_,i)=>mcStyleAt('chaos',seed,i).id);
 for(let i=1;i<run.length;i++)assert.notEqual(run[i],run[i-1]);
 for(let k=0;k<8;k++)assert.equal(new Set(run.slice(k*mcStyles.length,(k+1)*mcStyles.length)).size,mcStyles.length);
}
assert.equal(mcStyleAt('act','x',5).id,'act');

// Tilt: the same reading however the phone is held, one call per tilt.
const near=(a,b)=>assert.ok(Math.abs(a-b)<.02,`${a} vs ${b}`);
near(mcUp(0,0).z,1);near(mcUp(180,0).z,-1);near(mcUp(90,0).z,0);
for(const [b,g] of [[0,-90],[0,90],[90,0],[-90,0]])near(mcUp(b,g).z,0);
near(mcUp(0,-50).z,.643);near(mcUp(180,50).z,-.643); // landscape, rocked up and down: gamma flips, z does not jump
near(mcUp(130,0).z,-.643);near(mcUp(50,0).z,.643);
let armed=false;const fired=[];
for(const z of [.9,.7,.2,.1,-.3,-.65,-.9,-.7,-.5,-.1,0,.3,.61,.8,.2,-.59,0]){const t=mcTilt(armed,z);armed=t.armed;if(t.fire)fired.push(t.fire);}
assert.deepEqual(fired,['got','skip']);
assert.equal(mcSpin(mcUp(0,-90),0),90);assert.equal(mcSpin(mcUp(0,90),0),-90);assert.equal(mcSpin(mcUp(90,0),90),0);
assert.equal(mcSpin({x:.5,y:.5},90),90,'in between keeps the last turn');

// Turns, corrections and scores.
let g=startMc({...mcDefaults,names:['Asha',''],turnsEach:2},'seed',deck);
assert.equal(mcCard(g),deck[0]);
g=mcCall(g,'got',4200);g=mcCall(g,'skip',900);g=mcCall(g,'got',2100.4);g=mcCall(g,'late',300);
assert.equal(mcGot(mcTurn(g).calls),2);
g=mcFlip(g,3);assert.equal(mcGot(mcTurn(g).calls),3,'a buzzer shout can be counted');
g=mcFlip(g,3);assert.equal(mcTurn(g).calls[3].result,'late');
g=mcFlip(g,0);assert.equal(mcTurn(g).calls[0].result,'skip');g=mcFlip(g,0);
assert.equal(mcFlip(g,99),g);
assert.equal(mcOver(g),false);
g=mcNextTurn(g);assert.equal(mcTurn(g).player,1);assert.equal(mcCard(g),deck[4],'the next player gets fresh titles');
g=mcCall(g,'got',1500);
g=mcNextTurn(g);assert.equal(mcTurn(g).player,0);g=mcNextTurn(g);g=mcCall(g,'got',3000);
assert.equal(mcOver(g),true);assert.equal(mcNextTurn(g),g);
assert.deepEqual(mcStandings(g).map(s=>[s.name,s.got,s.rank,s.best]),[['Asha',2,1,2],['Player 2',2,1,1]]);
assert.equal(mcWinners(g).length,2);
assert.deepEqual(mcFastest(g),{id:deck[4],ms:1500,name:'Player 2'});
assert.equal(mcWinners(startMc(mcDefaults,'s',deck)).length,0);

// Sharing never names a title.
const text=mcShareText(g),card=mcCardData(g);
for(const id of deck.slice(0,6))assert.ok(!text.includes(movies[id].title)&&!JSON.stringify(card).includes(movies[id].title));
assert.match(text,/Asha 🟩🟧🟩⬛ 2\nPlayer 2 🟩🟩 2/);
assert.equal(card.score,2);assert.deepEqual(card.cells,['placed','skip','placed','miss']);

// Saves survive junk.
for(const raw of [null,'','nope','null','[]','{"names":[],"mode":"x","seconds":7,"recent":[-1,"a",2.5]}'])assert.deepEqual(parseMcSave(raw),mcDefaults);
assert.deepEqual(parseMcSave(JSON.stringify({names:['A\nB',5,'x'.repeat(40)],mode:'act',pool:'tv',seconds:90,turnsEach:3,recent:[4]})),{names:['A B','','x'.repeat(14)],mode:'act',pool:'tv',seconds:90,turnsEach:3,recent:[4]});
assert.deepEqual(mcRemember([1,2,3],[2,9]),[1,3,2,9]);
assert.equal(mcRemember(Array.from({length:400},(_,i)=>i),[999]).length,mcMemory);

assert.equal(xpForEvent({kind:'main',id:'m',at:0,players:3,titles:10}),65);
assert.equal(xpForEvent({kind:'main',id:'m',at:0,players:1,titles:0}),5);
console.log('Main Character rules passed.');
