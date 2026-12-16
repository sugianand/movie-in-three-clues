import assert from 'node:assert/strict';
import {peopleOf} from '../lib/redstring.ts';
import {seededRng} from '../lib/rewind.ts';
import {xpForEvent} from '../lib/progression.ts';
import {answersFor,botMove,buildTtBoard,canFill,canPlay,decodeMoves,encodeMoves,findTitles,openGame,parseTtLink,parseTtStore,playTt,replayTt,saveGame,startTt,titleCode,ttBank,ttBots,ttCardData,ttGrid,ttLines,ttLink,ttMaxTurns,ttName,ttOptions,ttShareText,ttTurnText,ttUrl,writeTtStore} from '../lib/tic-tac-show.ts';

const people=a=>a.kind==='star'||a.kind==='director';
const id=title=>ttBank.findIndex(t=>t.title===title);

// Every board can be filled with nine different titles, and the same seed always draws the same one.
const rows=new Set();let linked=0;
for(let i=0;i<250;i++){
 const b=buildTtBoard(`board${i}`);
 assert.equal(new Set([...b.cols,...b.rows].map(a=>a.label)).size,6,'no name or rule twice');
 assert.ok(b.cols.every(people));b.rows.forEach(r=>rows.add(r.label));if(b.rows.some(people))linked++;
 assert.ok(canFill(b.fits));
 b.fits.forEach((ids,c)=>{
  const col=b.cols[c%3],row=b.rows[Math.floor(c/3)];assert.ok(ids.length>0);
  for(const t of ids){
   const m=ttBank[t];
   for(const a of [col,row])if(a.kind==='star')assert.ok(m.cast.includes(a.label));else if(a.kind==='director')assert.ok(m.director.includes(a.label));
   if(row.label==='1990s')assert.ok(m.year>=1990&&m.year<2000);
   if(row.label==='Title is two words')assert.equal(m.title.split(' ').length,2);
  }
 });
 // Four choices, exactly one right, and nobody named on the square turns up in a wrong one.
 for(let c=0;c<9;c++){
  const o=ttOptions(b,startTt(),c);assert.equal(new Set(o).size,4);
  assert.equal(o.filter(x=>b.fits[c].includes(x)).length,1);
  assert.deepEqual(o,ttOptions(b,startTt(),c));
  for(const a of [b.cols[c%3],b.rows[Math.floor(c/3)]].filter(people))for(const x of o)assert.ok(a.ids.includes(x)||!peopleOf(ttBank[x]).has(a.label));
 }
}
assert.deepEqual(buildTtBoard('same1'),buildTtBoard('same1'));
assert.ok(rows.size>15&&linked>40&&linked<140,`${rows.size} kinds of row, ${linked} linked boards`);
assert.equal(canFill([[1],[1]]),false);assert.equal(canFill([[1,2],[1]]),true);

// Taking squares, missing, stealing once, and three in a row.
const b=buildTtBoard('table1');let s=startTt();
const right=c=>({cell:c,id:answersFor(b,s,c)[0]}),wrong=c=>({cell:c,id:ttOptions(b,s,c).find(x=>!b.fits[c].includes(x))});
s=playTt(b,s,right(0));assert.deepEqual([s.squares[0].side,s.turn,s.log[0].hit],[0,1,true]);
s=playTt(b,s,wrong(4));assert.equal(s.squares[4],null);assert.equal(s.turn,0);
assert.equal(playTt(b,s,{cell:0,id:null}),s,'your own square is not a move');
assert.equal(playTt(b,s,{cell:9,id:null}),s);
s=playTt(b,s,{cell:8,id:null});assert.equal(s.turn,1);
if(canPlay(b,s,0)){
 const taken=playTt(b,s,right(0));assert.equal(taken.squares[0].side,1);assert.deepEqual(taken.steals,[1,0]);assert.equal(taken.log.at(-1).steal,true);
 const missed=playTt(b,s,wrong(0));assert.equal(missed.squares[0].side,0);assert.deepEqual(missed.steals,[1,0],'a missed steal is spent');
 assert.equal(playTt(b,s,{cell:0,id:null}).steals[1],1,'passing keeps it');
}
s=startTt();
for(const c of [0,3,1,4])s=playTt(b,s,right(c));
assert.equal(s.end,null);s=playTt(b,s,right(2));
assert.deepEqual(s.end,{winner:0,line:[0,1,2]});assert.equal(canPlay(b,s,8),false);assert.equal(playTt(b,s,right(8)),s);
assert.equal(new Set(s.used).size,5);
// A board nobody can solve still ends.
s=startTt();for(let i=0;i<ttMaxTurns;i++){assert.equal(s.end,null);s=playTt(b,s,{cell:0,id:null});}
assert.deepEqual(s.end,{winner:null,line:null});

// Bots always make a legal move, finish the game, and the better ones win more.
const wins={intern:0,oracle:0};
for(let g=0;g<160;g++){
 const board=buildTtBoard(`bots${g%40}`),rng=seededRng(`g${g}`),seat=g%2?['intern','oracle']:['oracle','intern'];let t=startTt();
 while(!t.end){const n=playTt(board,t,botMove(board,t,seat[t.turn],rng));assert.notEqual(n,t);t=n;}
 if(t.end.winner!==null)wins[seat[t.end.winner]]++;
}
assert.ok(wins.oracle>wins.intern*2,JSON.stringify(wins));
{// The top bot takes an open win and blocks an open loss.
 const plan={...ttBots[2]};assert.equal(plan.plans,1);
 let t=startTt();for(const c of [0,3,1])t=playTt(b,t,{cell:c,id:answersFor(b,t,c)[0]});
 for(let i=0;i<20;i++)assert.equal(botMove(b,t,'oracle',seededRng(`b${i}`)).cell,2);
 t=playTt(b,playTt(b,t,{cell:4,id:answersFor(b,t,4)[0]}),{cell:8,id:null});
 for(let i=0;i<20;i++)assert.equal(botMove(b,t,'oracle',seededRng(`w${i}`)).cell,5);
}

// Typing
assert.equal(new Set(ttBank.map(t=>titleCode(t.title))).size,ttBank.length,'no two titles share a code');
assert.equal(findTitles('a').length,0);assert.deepEqual(findTitles('zzzzqq'),[]);
for(const t of ['Se7en','Zero Dark Thirty','Iron Man 3'])if(id(t)>=0)assert.equal(findTitles(t)[0],id(t),t);
assert.equal(findTitles('DARK KNIGHT RISES')[0],id('The Dark Knight Rises'));

// A whole game survives the trip through a link.
const play=(seed,cells)=>{const board=buildTtBoard(seed);let t=startTt();const moves=[];for(const c of cells){const m={cell:c,id:answersFor(board,t,c)[0]};moves.push(m);t=playTt(board,t,m);}return {moves,t};};
const {moves,t}=play('link123',[4,0,2]);moves.push({cell:8,id:null});
const game={seed:'link123',answer:'type',clock:false,names:["Zoë's (A)",'🦖 Sam & co'],moves},url=ttLink(game);
assert.ok(url.startsWith(ttUrl));assert.match(url,/^[\x21-\x7e]+$/);assert.doesNotMatch(url.slice(8),/['()\s<>"]/);
assert.deepEqual(parseTtLink(new URL(url).searchParams.get('tic')),game);
assert.equal(ttName('a.b‮c<'),'abc<');
for(const bad of [null,'','1','link123','link123.p1.a.b.9____','link123.p1.a.b.4zzzz','link123.x1..','LINK123.p1...','link123.p1...4','link123.p1...'+'0____'.repeat(ttMaxTurns+1),url.split('tic=')[1]+'.x','link123.p1...'+encodeMoves([moves[0],moves[0],moves[0]])])assert.equal(parseTtLink(bad),null,String(bad));
assert.deepEqual(decodeMoves(''),[]);assert.equal(replayTt(buildTtBoard('link123'),moves).log.length,4);

// Whose phone is it? The first link opens as O, the reply comes back to X, and an old link is not a second go.
const at=n=>({...game,moves:moves.slice(0,n)});
assert.deepEqual([openGame([],at(1)).side,openGame([],at(1)).known],[1,false]);
const mine=saveGame(parseTtStore(null),{...at(2),side:1,at:5}).games;
assert.deepEqual([openGame(mine,at(1)).moves.length,openGame(mine,at(1)).side,openGame(mine,at(3)).moves.length],[2,1,3]);
assert.equal(openGame(mine,{...at(0),moves:[{cell:0,id:null},moves[1],moves[2]]}).moves.length,2,'a different past is ignored');

// What is saved comes back, and rubbish does not.
const store=saveGame(parseTtStore('{"prefs":{"rival":"text","bot":"oracle","answer":"type","clock":false,"names":["Al",5]}}'),{...game,side:0,at:9});
assert.deepEqual(parseTtStore(writeTtStore(store)),store);
for(const junk of ['nope','null','[]','{"games":[{"seed":"x"},null,{"seed":"abcd","side":2,"moves":""}]}'])assert.deepEqual(parseTtStore(junk).games,[]);

// Sharing never names a title.
const names=['Ana','Bo'],used=t.used.map(x=>ttBank[x].title);
for(const text of [ttShareText(t,names),JSON.stringify(ttCardData(t,names)),ttTurnText(game,t,names).split('http')[0]])for(const u of used)assert.ok(!text.includes(u));
assert.equal(ttGrid(t).split('\n').length,3);assert.equal(ttLines.length,8);
assert.equal(xpForEvent({kind:'tic',id:'tic:1',at:0,hits:99,won:true}),8+63+30);
console.log('tic-tac-show: ok');
