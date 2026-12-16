import assert from 'node:assert/strict';
import {cardFrameDelta,stageMoment,stagePageTop,stageScrollDelta} from '../lib/stage-scroll.ts';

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

assert.equal(cardFrameDelta({top:100,bottom:640},76,740),0,'a card in view stays put');
assert.equal(cardFrameDelta({top:300,bottom:840},76,740),114,'below the fold: just far enough to show the bottom');
assert.equal(cardFrameDelta({top:-40,bottom:500},76,740),-116,'under the header: back down to the top');
assert.equal(cardFrameDelta({top:200,bottom:740},76,568),124,'too tall while playing: the clues start under the header');
assert.equal(cardFrameDelta({top:76,bottom:616},76,568,'bottom'),62,'too tall on the reveal: the title and the next button show');
assert.equal(cardFrameDelta({top:14,bottom:554},76,568,'bottom'),0,'and it stays there');
assert.equal(cardFrameDelta({top:14,bottom:554},76,568),-62,'the next round goes back to its first clue');

assert.equal(stagePageTop({top:190,bottom:560},76,740),0,'a stage that fits at the top leaves the page at the top');
const low=stagePageTop({top:190,bottom:620},76,568);
assert.ok(low>0&&190-low>=76&&620-low<=568,'a stage that runs off the bottom lands between the header and the edge');
assert.ok(800-stagePageTop({top:190,bottom:800},76,360)<=360,'one taller than the screen still shows its buttons');
console.log('PASS: new rounds, reveals and results bring the stage into view; clue changes and visible stages do not move the page.');
