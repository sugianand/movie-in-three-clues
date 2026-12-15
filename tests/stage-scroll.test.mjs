import assert from 'node:assert/strict';
import {stageMoment,stageScrollDelta} from '../lib/stage-scroll.ts';

assert.equal(stageMoment(null),'');
assert.equal(stageMoment({status:'lobby',roundStarted:5}),'','the lobby never moves the page');
const round=stageMoment({status:'playing',roundStarted:5});
assert.equal(stageMoment({status:'playing',roundStarted:5,stage:2}),round,'a new clue is not a new moment');
assert.notEqual(stageMoment({status:'reveal',roundStarted:5}),round);
assert.notEqual(stageMoment({status:'playing',roundStarted:6}),round);
assert.notEqual(stageMoment({status:'finished',roundStarted:5}),stageMoment({status:'reveal',roundStarted:5}));

assert.equal(stageScrollDelta({top:200,bottom:700},64,844),0,'a stage already in view stays put');
assert.equal(stageScrollDelta({top:-650,bottom:76},64,844),-724,'scrolled past the clue: back up to it');
assert.equal(stageScrollDelta({top:265,bottom:991},64,844),191,'guess box below the fold: move down');
assert.equal(stageScrollDelta({top:74,bottom:800},64,640),0,'a stage taller than the phone settles at the top');
assert.equal(stageScrollDelta({top:70,bottom:800},64,640),0,'tiny corrections are ignored');

console.log('PASS: new rounds, reveals and results bring the stage into view; clue changes and visible stages do not move the page.');
