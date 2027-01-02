import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newRoom,player,act,view,leaveRoom} from '../lib/game.ts';
const a=player('Host'),b=player('B'),c=player('C'),r=newRoom('ABC234',a,0);r.players.push(b,c);
assert.throws(()=>leaveRoom(r,'invalid'),/session/);assert.equal(r.players.length,3);
leaveRoom(r,a.token);assert.equal(r.host,b.id);assert.deepEqual(r.players.map(p=>p.name),['B','C']);assert.match(view(r,b.token,0).notice,/B is now the host/);
act(r,b.token,{action:'start'},0);const seen=[...r.seen];r.players[0].score=300;
leaveRoom(r,c.token);assert.equal(r.status,'lobby');assert.equal(b.score,0);assert.deepEqual(r.seen,seen);assert.match(r.notice,/match ended/);
assert.throws(()=>act(r,b.token,{action:'start'},1),/two players/);
leaveRoom(r,b.token);assert.equal(r.players.length,0);assert.equal(r.host,'');

const d=player('Director'),e=player('Editor'),f=player('Fan'),finished=newRoom('RESULT',d,0);finished.players.push(e,f);
finished.deck=[0];finished.round=0;finished.started=1000;finished.status='reveal';finished.matchMode='individual';
finished.players.forEach((p,index)=>{p.score=300-index*100;});
act(finished,d.token,{action:'next',round:0,roundStarted:1000},2000);
const result=structuredClone(finished.result),recap=structuredClone(finished.recap);
leaveRoom(finished,f.token);
assert.equal(finished.status,'finished','leaving after the match keeps the results open');
assert.deepEqual(finished.result,result,'the completed result snapshot stays available');
assert.deepEqual(finished.recap,recap,'the room recap remains shareable');
const finishedView=view(finished,d.token,2001);
assert.equal(finishedView.status,'finished');
assert.deepEqual(finishedView.players.map(player=>player.name),['Director','Editor'],'the rematch seats release the departed player');
assert.deepEqual(finishedView.resultPlayers.map(player=>({name:player.name,score:player.score})),[
 {name:'Director',score:300},{name:'Editor',score:200},{name:'Fan',score:100}
],'the immutable final standings retain every participant and score');
assert.doesNotMatch(finished.notice,/match ended/);

delete finished.result.players;
assert.deepEqual(view(finished,d.token,2002).resultPlayers.map(player=>player.name),['Director','Editor'],'legacy finished rooms fall back to active players');
const page=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');
assert.match(page,/const resultPlayers=game\?\.status==='finished'&&game\.resultPlayers\.length\?game\.resultPlayers:game\?\.players\?\?\[\]/);
assert.match(page,/MultiplayerResultCard result=\{resultGame!\}/,'the share card uses the immutable standings');
assert.match(page,/\?'PLAYER':'LEFT'/,'departed players are clearly marked in the final leaderboard');
console.log('PASS: invalid leave, host handoff, active-game reset, preserved completed results, rotation, minimum players and empty room.');
