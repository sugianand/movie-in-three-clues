import assert from 'node:assert/strict';
import {parseSetup,setupSummary,soloDefaults} from '../lib/solo.ts';

assert.deepEqual(parseSetup(null),soloDefaults);
assert.deepEqual(parseSetup('nope'),soloDefaults);
assert.deepEqual(parseSetup('null'),soloDefaults);
assert.deepEqual(parseSetup('{"mode":"blitz","pool":"tv","era":"modern","length":0,"peek":true}'),{mode:'blitz',pool:'tv',era:'modern',length:0,peek:true});
assert.deepEqual(parseSetup('{"mode":"x","pool":1,"era":"y","length":7,"peek":"yes"}'),soloDefaults);
assert.equal(setupSummary(soloDefaults),'Mixed movies · All years · 5 rounds');
assert.equal(setupSummary({...soloDefaults,mode:'blitz',peek:true}),'Mixed movies · All years · Poster Peek');
