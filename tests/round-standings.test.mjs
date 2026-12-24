import assert from 'node:assert/strict';
import {roundStandings} from '../lib/round-standings.ts';

const rows=roundStandings([
 {id:'a',name:'Ava',score:300,gain:0},
 {id:'b',name:'Bob',score:500,gain:300},
 {id:'c',name:'Cy',score:300,gain:100},
 {id:'d',name:'Dee',score:0,gain:-100,out:true},
]);
assert.deepEqual(rows.map(r=>r.id),['b','c','a','d'],'sorted by score, then this round, out players last');
assert.deepEqual(rows.map(r=>r.rank),[1,2,2,4],'ties share a rank');
const by=Object.fromEntries(rows.map(r=>[r.id,r]));
assert.equal(by.b.move,1,'Bob climbed from 2nd to 1st');
assert.equal(by.a.move,-1,'Ava slipped from 1st to 2nd');
assert.equal(by.c.move,0,'Cy stays in a shared 2nd');
assert.equal(by.d.move,0,'knocked-out players never move');
assert.deepEqual(roundStandings([{id:'x',name:'X',score:0,gain:0}]).map(r=>r.move),[0]);
console.log('PASS: round standings rank, tie and movement.');
