import assert from 'node:assert/strict';
import {podium} from '../lib/podium.ts';
const row=(name,score,extra={})=>({id:name,name,score,...extra});
const shape=steps=>steps.map(s=>[s.rank,s.entries.map(e=>e.name).join('+')]);
assert.deepEqual(shape(podium([row('a',100),row('b',500),row('c',300),row('d',50)])),[[1,'b'],[2,'c'],[3,'a']]);
assert.deepEqual(shape(podium([row('a',300),row('b',300),row('c',100),row('d',50)])),[[1,'a+b'],[3,'c']]);
assert.deepEqual(shape(podium([row('a',900),row('b',300),row('c',300),row('d',300),row('e',0)])),[[1,'a'],[2,'b+c+d']]);
assert.deepEqual(shape(podium([row('a',0),row('b',0),row('c',0),row('d',0)])),[[1,'a+b+c+d']]);
assert.deepEqual(shape(podium([row('a',4),row('b',3),row('c',2),row('d',1),row('e',1)])),[[1,'a'],[2,'b'],[3,'c']]);
assert.deepEqual(shape(podium([row('purple',200),row('gold',400)])),[[1,'gold'],[2,'purple']]);
// Elimination: the survivor wins even with fewer points; a shared knockout round is a shared place.
assert.deepEqual(shape(podium([row('early',900,{out:true,outRound:0}),row('last',100),row('x',300,{out:true,outRound:2}),row('y',200,{out:true,outRound:2})],true)),[[1,'last'],[2,'x+y']]);
assert.deepEqual(podium([]),[]);
console.log('podium: ok');
