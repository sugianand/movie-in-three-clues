import assert from 'node:assert/strict';
import {parseSetup,setupSummary,soloDefaults,nearMiss,highlights,solveTime} from '../lib/solo.ts';

assert.deepEqual(parseSetup(null),soloDefaults);
assert.deepEqual(parseSetup('nope'),soloDefaults);
assert.deepEqual(parseSetup('null'),soloDefaults);
assert.deepEqual(parseSetup('{"mode":"blitz","pool":"tv","era":"modern","length":0,"peek":true}'),{mode:'blitz',pool:'tv',era:'modern',length:0,peek:true});
assert.deepEqual(parseSetup('{"mode":"x","pool":1,"era":"y","length":7,"peek":"yes"}'),soloDefaults);
assert.equal(setupSummary(soloDefaults),'Mixed movies · All years · 5 rounds');
assert.equal(setupSummary({...soloDefaults,mode:'blitz',peek:true}),'Mixed movies · All years · Poster Peek');

const film=(title,year=2000)=>({title,year});
assert.equal(nearMiss('Titanic (1953)',film('Titanic',1997)),'year');
assert.equal(nearMiss('Dhoom',film('Dhoom 2')),'series');
assert.equal(nearMiss('Avengers: Infinity War',film('Avengers: Endgame')),'series');
assert.equal(nearMiss('Harry Potter and the Goblet of Fire',film('Harry Potter and the Chamber of Secrets')),'series');
assert.equal(nearMiss('Intersteler jr',film('Interstellar')),'spelling');
assert.equal(nearMiss('Love Actually',film('Love Aaj Kal')),null);
assert.equal(nearMiss('Aliens',film('Alien'),['Aliens']),null);
assert.equal(nearMiss('Avatar',film('Titanic')),null);
assert.equal(nearMiss('   ',film('Titanic')),null);
assert.deepEqual(highlights([{points:300,solvedOn:1,ms:5000},{points:200,solvedOn:2,ms:3200},{points:0,solvedOn:0,ms:10}]),{snipes:1,fastestMs:3200});
assert.deepEqual(highlights([]),{snipes:0,fastestMs:null});
assert.equal(solveTime(3240),'3.2s');
