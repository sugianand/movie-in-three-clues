import assert from 'node:assert/strict';
import {newRoom,player,act,view,movies,advance,leaveRoom} from '../lib/game.ts';
function setup(n){
 const ps=Array.from({length:n},(_,i)=>player('P'+i));const r=newRoom('ELM234',ps[0],1000);r.players=ps;
 act(r,ps[0].token,{action:'settings',settings:{collection:'mixed',era:'all',mode:'elimination'}},1000);
 return {r,ps};
}
const title=r=>movies[r.deck[r.round]].title;
const guess=(r,p,now,stage=0,g)=>act(r,p.token,{action:'guess',round:r.round,stage,guess:g??title(r)},now);
const miss=(r,p,now)=>act(r,p.token,{action:'guess',round:r.round,stage:0,guess:'zzz not a movie'},now);
const T=1000;
// 3-player minimum, advertised feature
{const {r,ps}=setup(2);assert.throws(()=>act(r,ps[0].token,{action:'start'},T),/Elimination needs 3-8/);
 const v=view(r,ps[0].token,T);assert.deepEqual(v.features,['elimination','reveal-solvers']);assert.equal(v.totalRounds,10);}
// Basic: lowest scorer out; unsolved counts as 0; eliminated guesses rejected
{const {r,ps}=setup(4);act(r,ps[0].token,{action:'start'},T);assert.equal(r.matchMode,'elimination');
 const t0=r.started;
 guess(r,ps[0],t0+1);guess(r,ps[1],t0+2);guess(r,ps[2],t0+3,0);miss(r,ps[3],t0+4);
 // P3 missed clue 1; round ends by timeout
 advance(r,t0+50000);assert.equal(r.status,'reveal');
 assert.equal(ps[3].out,0);assert.equal(ps[0].out,undefined);
 let v=view(r,ps[0].token,t0+50000);assert.equal(v.elimination.alive,3);assert.deepEqual(v.elimination.last.names,['P3']);assert.equal(v.players[3].out,true);
 act(r,ps[0].token,{action:'next',round:0},t0+50001);
 assert.throws(()=>act(r,ps[3].token,{action:'guess',round:1,stage:0,guess:title(r)},r.started+1),/eliminated/);
 assert.equal(ps[3].score,0);
 // spectators-out can still react after reveal
 // reconnect: view derived purely from stored state
 const copy=JSON.parse(JSON.stringify(r));v=view(copy,ps[3].token,r.started+1);assert.equal(v.me.out,true);assert.equal(v.elimination.alive,3);
 // round advances when only alive players are done
 for(const p of ps.slice(0,3))guess(r,p,r.started+5);assert.equal(r.status,'reveal');
}
// Ties at the bottom all go out
{const {r,ps}=setup(5);act(r,ps[0].token,{action:'start'},T);const t0=r.started;
 guess(r,ps[0],t0+1);guess(r,ps[1],t0+2);guess(r,ps[2],t0+3);miss(r,ps[3],t0+4);miss(r,ps[4],t0+5);
 advance(r,t0+50000);assert.deepEqual(ps.map(p=>p.out),[undefined,undefined,undefined,0,0]);
 assert.equal(view(r,ps[0].token,t0+50000).elimination.alive,3);}
// All tied: nobody out
{const {r,ps}=setup(3);act(r,ps[0].token,{action:'start'},T);const t0=r.started;
 advance(r,t0+50000);assert.equal(r.status,'reveal');assert.ok(ps.every(p=>p.out===undefined));
 const v=view(r,ps[0].token,t0+50000);assert.equal(v.elimination.last.none,true);assert.equal(v.elimination.alive,3);}
// Play to a sole survivor, then replay resets
{const {r,ps}=setup(3);act(r,ps[0].token,{action:'start'},T);let t=r.started;
 // round 0: P0 and P1 solve, P2 missing -> P2 out
 guess(r,ps[0],t+1);guess(r,ps[1],t+2);advance(r,t+50000);assert.equal(ps[2].out,0);
 act(r,ps[0].token,{action:'next',round:0},t+50001);t=r.started;
 guess(r,ps[0],t+1);miss(r,ps[1],t+2);advance(r,t+50000);assert.equal(ps[1].out,1);
 assert.equal(view(r,ps[0].token,t+50000).elimination.alive,1);
 act(r,ps[0].token,{action:'next',round:1},t+50001);
 assert.equal(r.status,'finished');const v=view(r,ps[2].token,t+50002);assert.deepEqual(v.winners,['P0']);assert.deepEqual(v.winnerIds,[ps[0].id]);
 assert.equal(r.round,1);
 act(r,ps[0].token,{action:'replay'},t+60000);assert.ok(ps.every(p=>p.out===undefined));assert.equal(r.eliminations,undefined);}
// Round cap: nobody can be eliminated (all tied every round) -> highest total wins at cap
{const {r,ps}=setup(3);act(r,ps[0].token,{action:'start'},T);
 for(let i=0;i<10;i++){const t=r.started;if(i===4){guess(r,ps[0],t+1);guess(r,ps[1],t+2);guess(r,ps[2],t+3);}
  advance(r,t+50000);assert.equal(r.status,'reveal');if(i<9)act(r,ps[0].token,{action:'next',round:i},t+50001);}
 act(r,ps[0].token,{action:'next',round:9},r.started+50001);assert.equal(r.status,'finished');
 const v=view(r,ps[0].token,r.started+50002);assert.equal(v.winners.length,3);assert.equal(v.elimination.alive,3);}
// An eliminated player leaving does not end the match; a normal match is unaffected
{const {r,ps}=setup(4);act(r,ps[0].token,{action:'start'},T);const t0=r.started;
 guess(r,ps[0],t0+1);guess(r,ps[1],t0+2);guess(r,ps[2],t0+3);advance(r,t0+50000);assert.equal(ps[3].out,0);
 leaveRoom(r,ps[3].token);assert.equal(r.status,'reveal');assert.equal(r.players.length,3);}
{const ps=[player('A'),player('B'),player('C')];const r=newRoom('NRM234',ps[0],1000);r.players=ps;act(r,ps[0].token,{action:'start'},T);
 assert.equal(r.matchMode,'individual');advance(r,r.started+50000);assert.ok(ps.every(p=>p.out===undefined));assert.equal(view(r,ps[0].token,r.started+50000).elimination,null);}
console.log('PASS: elimination rules');
{const {dangerIds,supportsElimination,elimStartBlock}=await import('../lib/elimination-ui.ts');
 assert.deepEqual(dangerIds([{id:'a',name:'a',score:0},{id:'b',name:'b',score:0},{id:'c',name:'c',score:0}]),[]);
 assert.deepEqual(dangerIds([{id:'a',name:'a',score:300},{id:'b',name:'b',score:100},{id:'c',name:'c',score:100,out:true},{id:'d',name:'d',score:200}]),['b']);
 assert.equal(supportsElimination({}),false);assert.equal(supportsElimination({features:['elimination']}),true);
 assert.match(elimStartBlock({settings:{mode:'elimination'},players:[1,2],spectators:[]}),/3 players/);
 console.log('PASS: elimination ui helpers');}
// Results count the rounds played, not the 10-round cap, and survivors outrank knocked-out players with more points
{const {withPlayedRounds}=await import('../lib/elimination-ui.ts');const {multiplayerCardData}=await import('../lib/share-card.ts');const {multiplayerCardSvg}=await import('../lib/multiplayer-card.ts');
 const {personalMatchSummary}=await import('../lib/personal-match-summary.ts');const {recordMovieNight,emptyMovieNightPassport}=await import('../lib/movie-night-passport.ts');
 const {r,ps}=setup(3);act(r,ps[0].token,{action:'start'},T);
 const t0=r.started;guess(r,ps[0],t0+1);guess(r,ps[1],t0+2);advance(r,t0+50000);assert.equal(ps[2].out,0);
 act(r,ps[0].token,{action:'next',round:0},t0+50001);const t1=r.started;guess(r,ps[0],t1+1);advance(r,t1+50000);assert.equal(ps[1].out,1);
 ps[1].score=ps[0].score+500; // an earlier lead the knocked-out player keeps
 act(r,ps[0].token,{action:'next',round:1},t1+50001);
 const raw=view(r,ps[0].token,t1+50002);assert.equal(raw.status,'finished');assert.equal(raw.totalRounds,10);
 const won=withPlayedRounds(raw),lost=withPlayedRounds(view(r,ps[1].token,t1+50002));assert.equal(won.totalRounds,2);
 assert.match(personalMatchSummary(won).headline,/Perfect slate/);
 assert.equal(recordMovieNight(emptyMovieNightPassport(),{...won,seriesMatches:1}).perfectMatches,1);
 const card=multiplayerCardData(won);assert.deepEqual(card.cells,['c1','c1']);assert.match(card.subtitle,/Elimination · 2 rounds/);assert.equal(card.badge,'WINNER');assert.equal(card.stats[0].value,'#1 of 3');
 assert.equal(multiplayerCardData(lost).badge,undefined);assert.equal(multiplayerCardData(lost).stats[0].value,'#2 of 3');
 const svg=multiplayerCardSvg(won);assert.match(svg,/ELIMINATION · 2 ROUNDS/);assert.match(svg,/1\. P0/);assert.match(svg,/2\. P1/);
 assert.equal(withPlayedRounds({...raw,status:'playing'}).totalRounds,10);assert.equal(withPlayedRounds({...raw,matchMode:'individual'}).totalRounds,10);
 console.log('PASS: elimination results count rounds played');}
