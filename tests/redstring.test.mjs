import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {shareCardAlt,shareCardFilename} from '../lib/share-card.ts';
import {buildRsBoard,buyRsClue,fairBoard,groupOf,herrings,judge,nextClue,parseRsChallenge,parseRsSave,peopleOf,pullString,replayRs,rsBank,rsCardData,rsChallengeUrl,rsDailySeed,rsMaxPoints,rsPoints,rsShareText,sameFranchise,saveRsBest,saveRsDaily,startRs} from '../lib/redstring.ts';

const posters=posterMap(buildPosterIndex(JSON.parse(fs.readFileSync(new URL('../public/posters/sources.json',import.meta.url),'utf8'))),rsBank,rsBank.keys());
const ids=[...rsBank.keys()].filter(i=>posters.has(i));

/* ---------- Boards ---------- */
let lures=0,count=0;
for(const level of ['stars','deep','daily'])for(let n=0;n<25;n++){
 const board=buildRsBoard(ids,rsBank,`seed${n}`,level),tag=`${level} ${n}`;
 assert.ok(board,`${tag} builds`);
 assert.equal(new Set(board.tiles).size,16,`${tag} has 16 different posters`);
 assert.equal(new Set(board.tiles.map(i=>posters.get(i))).size,16,`${tag} never repeats a picture`);
 assert.ok(fairBoard(board.groups,rsBank),`${tag} is fair`);
 // Brute force: every set of four on the wall with a person in common is one of the four groups.
 const sets=new Set();
 for(let a=0;a<13;a++)for(let b=a+1;b<14;b++)for(let c=b+1;c<15;c++)for(let d=c+1;d<16;d++){
  const four=[a,b,c,d].map(i=>board.tiles[i]);
  if([...peopleOf(rsBank[four[0]])].some(p=>four.every(id=>peopleOf(rsBank[id]).has(p))))sets.add([...four].sort((x,y)=>x-y).join());
 }
 assert.deepEqual([...sets].sort(),board.groups.map(g=>[...g.ids].sort((x,y)=>x-y).join()).sort(),`${tag} has exactly one solution`);
 for(const x of board.tiles)for(const y of board.tiles)assert.ok(x===y||!sameFranchise(rsBank[x].title,rsBank[y].title),`${tag}: ${rsBank[x].title} / ${rsBank[y].title}`);
 lures+=herrings(board.groups,rsBank);count++;
}
assert.ok(lures/count>=3,`boards carry red herrings (${(lures/count).toFixed(1)} on average)`);
assert.deepEqual(buildRsBoard(ids,rsBank,'same','stars'),buildRsBoard(ids,rsBank,'same','stars'));
assert.notDeepEqual(buildRsBoard(ids,rsBank,'same','stars').tiles,buildRsBoard(ids,rsBank,'other','stars').tiles);
assert.equal(buildRsBoard(ids.slice(0,6),rsBank,'x','stars'),null,'too few titles is no board, not a broken one');
assert.ok(sameFranchise('Iron Man','Iron Man 2')&&sameFranchise('The Dark Knight','The Dark Knight Rises')&&sameFranchise('X2','X-Men')&&sameFranchise('Divergent','Insurgent')&&sameFranchise('Skyfall','Spectre')&&!sameFranchise('2012','127 Hours')&&!sameFranchise('The Departed','The Aviator'));

/* ---------- Playing ---------- */
const board=buildRsBoard(ids,rsBank,'play','stars'),g=board.groups.map(x=>x.ids),fresh=startRs('free','stars','play1',board);
const close=[g[0][0],g[0][1],g[0][2],g[1][0]],wide=[g[0][0],g[0][1],g[1][0],g[1][1]];
assert.equal(judge(fresh,g[0]),'hit');assert.equal(judge(fresh,close),'close');assert.equal(judge(fresh,wide),'miss');
assert.equal(judge(fresh,g[0].slice(0,3)),'invalid');assert.equal(judge(fresh,[g[0][0],g[0][0],g[0][1],g[0][2]]),'invalid');
let run=pullString(fresh,close);
assert.equal(run.hearts,3);assert.equal(rsPoints(run),0);
assert.equal(judge(run,[...close].reverse()),'repeat');assert.equal(pullString(run,[...close].reverse()),run,'a repeat costs nothing');
run=pullString(run,g[2]);assert.equal(rsPoints(run),200);assert.equal(judge(run,g[2]),'invalid');
run=pullString(run,g[0]);assert.equal(run.over,false);
run=pullString(run,g[3]);
assert.ok(run.over);assert.deepEqual(run.solved,[2,0,3,1],'the last group closes itself');assert.equal(rsPoints(run),950);
assert.equal(pullString(run,g[1]),run);
assert.equal(rsPoints([g[0],g[1],g[2]].reduce(pullString,fresh)),rsMaxPoints);

// Clues name the hardest open group first and run out after three.
let hinted=buyRsClue(fresh);assert.deepEqual(hinted.clues,[3]);
hinted=buyRsClue(pullString(hinted,g[2]));assert.deepEqual(hinted.clues,[3,1]);assert.equal(rsPoints(hinted),50);
hinted=buyRsClue(hinted);assert.equal(nextClue(hinted),-1);assert.equal(buyRsClue(hinted),hinted);

// Four mistakes end it.
const wrong=[close,wide,[g[2][0],g[2][1],g[3][0],g[3][1]],[g[0][0],g[1][0],g[2][0],g[3][0]]];
const lost=wrong.reduce(pullString,fresh);
assert.ok(lost.over);assert.equal(lost.hearts,0);assert.equal(judge(lost,g[0]),'invalid');

/* ---------- Saves ---------- */
const day='2026-12-15',daily=buildRsBoard(ids,rsBank,rsDailySeed(day),'daily'),dg=daily.groups.map(x=>x.ids);
const start=replayRs(rsDailySeed(day),daily),empty=parseRsSave(null);
const half=buyRsClue(pullString(pullString(start,wide.map((_,i)=>dg[i%2][i])),dg[1]));
const kept=parseRsSave(JSON.stringify(saveRsDaily(empty,day,half)));
assert.deepEqual(replayRs(rsDailySeed(day),daily,kept.daily),half,'a refresh resumes exactly');
assert.equal(kept.streak.days,0);
const done=[dg[0],dg[1],dg[2]].reduce(pullString,start),one=saveRsDaily(empty,day,done);
assert.deepEqual(one.streak,{days:1,last:day});assert.equal(saveRsDaily(one,day,done).streak.days,1);
assert.equal(saveRsDaily(one,'2026-12-16',done).streak.days,2);assert.equal(saveRsDaily(one,'2026-12-18',done).streak.days,1);
assert.deepEqual(parseRsSave('{"bests":{"stars":99999,"deep":-4},"daily":{"day":"x"},"streak":{"last":5}}'),{bests:{stars:rsMaxPoints},streak:{days:0,last:''}});
assert.deepEqual(parseRsSave('{oops'),empty);
assert.deepEqual(parseRsSave('{"daily":{"day":"2026-12-15","tries":[[1,2],[1,2,3,"4"],[1,2,3,4]],"clues":[9,2]}}').daily,{day,tries:[[1,2,3,4]],clues:[2]});
const best=saveRsBest(empty,'deep',400);assert.ok(best.isBest);assert.equal(saveRsBest(best.save,'deep',400).isBest,false);

/* ---------- Links, sharing, XP ---------- */
assert.deepEqual(parseRsChallenge(rsChallengeUrl(run).split('string=')[1]),{level:'stars',seed:'play1',target:950});
for(const bad of [null,'','1','stars.ab.1','tv.abcdef.100','stars.abcdef.x'])assert.equal(parseRsChallenge(bad),null);
for(const text of [rsShareText(run,day),rsShareText({...run,kind:'daily'},day),JSON.stringify(rsCardData(run,day,true))]){
 for(const id of board.tiles)assert.ok(!text.includes(rsBank[id].title),'no titles in a share');
 for(const x of board.groups)assert.ok(!text.includes(x.name),'no names in a share');
}
assert.equal(rsShareText(run,day).split('\n').filter(l=>/^(🟩|🟨|🟦|🟪){4}$/u.test(l)).length,4);
assert.equal(shareCardFilename(rsCardData(run,day,false)),'three-clues-string-red-string.png');
assert.match(shareCardAlt(rsCardData(run,day,false)),/4 guesses/);
const xp={kind:'string',id:'rs:1',at:1,groups:4,points:1000,daily:true};
assert.equal(xpForEvent(xp),150);assert.equal(xpForEvent({...xp,groups:0,points:0,daily:false}),10);
const once=applyEvent(emptyProgression(),xp);assert.equal(applyEvent(once.state,xp).award.duplicate,true);
assert.equal(groupOf(board,-1),-1);
console.log(`Red String tests passed (${(lures/count).toFixed(1)} red herrings a board).`);
